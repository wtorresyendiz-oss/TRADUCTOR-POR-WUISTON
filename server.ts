import "dotenv/config";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import express from "express";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { createServer as createViteServer } from "vite";

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

const ALLOWED_TARGETS = new Set(["es", "en"]);
const ALLOWED_VOICES = new Set([
  "Kore",
  "Puck",
  "Charon",
  "Zephyr",
  "Fenrir",
  "Aoede",
  "Leda",
  "Orus",
]);

interface GlossaryEntry {
  source: string;
  target: string;
}

interface ClientMessage {
  type: "start" | "audio" | "audio_output" | "stop";
  targetLanguage?: string;
  voiceName?: string;
  playAudio?: boolean;
  glossary?: GlossaryEntry[];
  data?: string;
}

const apiKey = process.env.GEMINI_API_KEY?.trim() || "";

// Live API (BidiGenerateContent) requires v1beta at client construction time.
const liveAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function buildGlossaryInstruction(
  targetLanguage: "es" | "en",
  glossary: GlossaryEntry[]
): string | undefined {
  const sanitized = glossary
    .filter(
      (item) =>
        item &&
        typeof item.source === "string" &&
        typeof item.target === "string" &&
        item.source.trim().length > 0 &&
        item.target.trim().length > 0
    )
    .slice(0, 30)
    .map((item) => {
      const src = item.source.trim().slice(0, 40).replace(/[\r\n]/g, " ");
      const tgt = item.target.trim().slice(0, 40).replace(/[\r\n]/g, " ");
      return targetLanguage === "es" ? `"${src}" -> "${tgt}"` : `"${tgt}" -> "${src}"`;
    });

  if (sanitized.length === 0) return undefined;

  return `Gaming voice-chat glossary (use when matching): ${sanitized.join(", ")}.`;
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function formatErrorMessage(err: unknown): { code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes("api_key") || lower.includes("api key") || lower.includes("permission_denied") || lower.includes("403")) {
    return {
      code: "API_KEY_INVALID",
      message: "La clave de API de Gemini no es válida o falta en el servidor. Revísala en Settings > Secrets.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      code: "QUOTA_EXCEEDED",
      message: "Se alcanzó el límite de cuota de la API. Espera un momento o revisa tu plan en Settings > Secrets.",
    };
  }
  return {
    code: "LIVE_SESSION_ERROR",
    message: raw.slice(0, 220) || "Error al conectar con el servicio de traducción en vivo.",
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: "256kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws/translate", maxPayload: 1024 * 1024 });

  wss.on("connection", (clientWs) => {
    let sessionPromise: Promise<Awaited<ReturnType<typeof liveAi.live.connect>>> | null = null;
    let activeSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let closed = false;
    let sendAudioOutput = false;
    let currentTarget: "es" | "en" = "es";

    const cleanupSession = () => {
      closed = true;
      if (activeSession) {
        try {
          activeSession.close();
        } catch {
          // Ignore close errors during teardown
        }
        activeSession = null;
      }
      sessionPromise = null;
    };

    const startLiveSession = async (msg: ClientMessage) => {
      if (!process.env.GEMINI_API_KEY?.trim()) {
        safeSend(clientWs, {
          type: "error",
          code: "MISSING_API_KEY",
          message: "Falta configurar GEMINI_API_KEY en Settings > Secrets para iniciar la traducción en vivo.",
        });
        return;
      }

      if (sessionPromise) {
        return;
      }

      const rawTarget = msg.targetLanguage || "es";
      if (!ALLOWED_TARGETS.has(rawTarget)) {
        safeSend(clientWs, {
          type: "error",
          code: "INVALID_LANGUAGE",
          message: "Solo se admiten traducciones entre inglés (en) y español (es).",
        });
        return;
      }

      currentTarget = rawTarget as "es" | "en";
      sendAudioOutput = Boolean(msg.playAudio);

      const voiceName =
        msg.voiceName && ALLOWED_VOICES.has(msg.voiceName) ? msg.voiceName : undefined;
      const glossaryInstruction = Array.isArray(msg.glossary)
        ? buildGlossaryInstruction(currentTarget, msg.glossary)
        : undefined;

      safeSend(clientWs, { type: "status", state: "connecting" });

      const config: Parameters<typeof liveAi.live.connect>[0]["config"] = {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        translationConfig: {
          targetLanguageCode: currentTarget,
          echoTargetLanguage: false,
        },
        ...(voiceName
          ? {
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            }
          : {}),
        ...(glossaryInstruction ? { systemInstruction: glossaryInstruction } : {}),
      };

      sessionPromise = liveAi.live.connect({
        model: "gemini-4-live-translate",
        config,
        callbacks: {
          onopen: () => {
            if (!closed) {
              safeSend(clientWs, {
                type: "status",
                state: "live",
                targetLanguage: currentTarget,
              });
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (closed || clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (!content) return;

            if (content.inputTranscription?.text) {
              safeSend(clientWs, {
                type: "input_transcript",
                text: content.inputTranscription.text,
              });
            }

            if (content.outputTranscription?.text) {
              safeSend(clientWs, {
                type: "output_transcript",
                text: content.outputTranscription.text,
              });
            }

            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data && sendAudioOutput) {
                safeSend(clientWs, {
                  type: "audio",
                  data: part.inlineData.data,
                });
              }
            }

            if (content.interrupted) {
              safeSend(clientWs, { type: "interrupted" });
            }

            if (content.turnComplete) {
              safeSend(clientWs, { type: "turn_complete" });
            }
          },
          onerror: (err: unknown) => {
            if (closed) return;
            const formatted = formatErrorMessage(err);
            safeSend(clientWs, { type: "error", ...formatted });
          },
          onclose: (event: CloseEvent) => {
            if (closed) return;
            closed = true;
            activeSession = null;
            sessionPromise = null;
            safeSend(clientWs, {
              type: "status",
              state: "closed",
              reason: event?.reason || "",
              code: event?.code,
            });
          },
        },
      });

      try {
        activeSession = await sessionPromise;
        if (closed) {
          activeSession.close();
          activeSession = null;
        }
      } catch (err) {
        if (!closed) {
          const formatted = formatErrorMessage(err);
          safeSend(clientWs, { type: "error", ...formatted });
          safeSend(clientWs, { type: "status", state: "closed" });
        }
        cleanupSession();
      }
    };

    clientWs.on("message", (rawData) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        return;
      }

      if (msg.type === "start") {
        void startLiveSession(msg);
        return;
      }

      if (msg.type === "audio_output") {
        sendAudioOutput = Boolean(msg.playAudio);
        return;
      }

      if (msg.type === "stop") {
        cleanupSession();
        safeSend(clientWs, { type: "status", state: "closed" });
        return;
      }

      if (msg.type === "audio" && typeof msg.data === "string" && msg.data.length > 0) {
        if (!sessionPromise || closed) return;
        sessionPromise
          .then((session) => {
            if (!closed) {
              session.sendRealtimeInput({
                audio: { data: msg.data as string, mimeType: "audio/pcm;rate=16000" },
              });
            }
          })
          .catch(() => {
            // Handled in startLiveSession
          });
      }
    });

    clientWs.on("close", () => {
      cleanupSession();
    });

    clientWs.on("error", () => {
      cleanupSession();
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`SubComms server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start SubComms server:", err);
  process.exit(1);
});
