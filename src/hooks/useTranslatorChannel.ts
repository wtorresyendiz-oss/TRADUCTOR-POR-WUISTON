import { useCallback, useEffect, useRef, useState } from "react";
import {
  CaptureHandle,
  PcmAudioPlayer,
  requestMicrophoneStream,
  requestSystemAudioStream,
  startPcmCapture,
} from "../lib/audioEngine";
import {
  ChannelId,
  ChannelRuntimeState,
  GlossaryTerm,
  TargetLanguage,
  TranscriptEntry,
} from "../types/translator";

interface UseTranslatorChannelOptions {
  id: ChannelId;
  targetLanguage: TargetLanguage;
  voiceName: string;
  playAudio: boolean;
  volume: number;
  glossary: GlossaryTerm[];
  ultraLight: boolean;
  micDeviceId?: string;
  pttEnabled?: boolean;
  pttKey?: string;
  onFinalEntry: (entry: TranscriptEntry) => void;
}

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useTranslatorChannel(options: UseTranslatorChannelOptions) {
  const {
    id,
    targetLanguage,
    voiceName,
    playAudio,
    volume,
    glossary,
    ultraLight,
    micDeviceId,
    pttEnabled = false,
    pttKey = "KeyV",
    onFinalEntry,
  } = options;

  const [runtime, setRuntime] = useState<ChannelRuntimeState>({
    id,
    state: "idle",
    error: null,
    level: 0,
    liveOriginal: "",
    liveTranslated: "",
    sourceLabel: "",
    pttActive: false,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const captureRef = useRef<CaptureHandle | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const liveOrigRef = useRef("");
  const liveTransRef = useRef("");
  const liveEntryIdRef = useRef<string | null>(null);
  const finalizeTimerRef = useRef<number | null>(null);
  const isStoppingRef = useRef(false);

  // Refs synced for callbacks without stale closures
  const playAudioRef = useRef(playAudio);
  const ultraLightRef = useRef(ultraLight);
  const pttEnabledRef = useRef(pttEnabled);
  const pttHeldRef = useRef(false);
  const onFinalEntryRef = useRef(onFinalEntry);

  playAudioRef.current = playAudio;
  ultraLightRef.current = ultraLight;
  pttEnabledRef.current = pttEnabled;
  onFinalEntryRef.current = onFinalEntry;

  // Update playback volume and notify server mid-session when audio output toggles
  useEffect(() => {
    playerRef.current?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "audio_output", playAudio }));
    }
    if (!playAudio) {
      playerRef.current?.clear();
    }
  }, [playAudio]);

  // Push-to-Talk keyboard listener (only for outgoing microphone)
  useEffect(() => {
    if (id !== "outgoing" || !pttEnabled) {
      pttHeldRef.current = false;
      setRuntime((prev) => (prev.pttActive ? { ...prev, pttActive: false } : prev));
      return;
    }

    const isEditableTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || e.repeat) return;
      if (e.code === pttKey) {
        pttHeldRef.current = true;
        setRuntime((prev) => ({ ...prev, pttActive: true }));
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === pttKey) {
        pttHeldRef.current = false;
        setRuntime((prev) => ({ ...prev, pttActive: false }));
      }
    };

    const handleBlur = () => {
      pttHeldRef.current = false;
      setRuntime((prev) => ({ ...prev, pttActive: false }));
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, [id, pttEnabled, pttKey]);

  const flushLiveEntry = useCallback(() => {
    if (finalizeTimerRef.current !== null) {
      window.clearTimeout(finalizeTimerRef.current);
      finalizeTimerRef.current = null;
    }
    const orig = liveOrigRef.current.trim();
    const trans = liveTransRef.current.trim();
    if (!orig && !trans) return;

    const entry: TranscriptEntry = {
      id: liveEntryIdRef.current || createId(),
      channel: id,
      targetLanguage,
      original: orig,
      translated: trans,
      timestamp: Date.now(),
      isLive: false,
    };
    liveOrigRef.current = "";
    liveTransRef.current = "";
    liveEntryIdRef.current = null;

    setRuntime((prev) => ({
      ...prev,
      liveOriginal: "",
      liveTranslated: "",
    }));
    onFinalEntryRef.current(entry);
  }, [id, targetLanguage]);

  const scheduleFinalize = useCallback(() => {
    if (finalizeTimerRef.current !== null) {
      window.clearTimeout(finalizeTimerRef.current);
    }
    finalizeTimerRef.current = window.setTimeout(() => {
      flushLiveEntry();
    }, 2200);
  }, [flushLiveEntry]);

  const stop = useCallback(() => {
    isStoppingRef.current = true;
    flushLiveEntry();

    if (captureRef.current) {
      captureRef.current.stop();
      captureRef.current = null;
    }

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: "stop" }));
        }
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }

    playerRef.current?.clear();
    setRuntime((prev) => ({
      ...prev,
      state: "idle",
      level: 0,
      liveOriginal: "",
      liveTranslated: "",
      sourceLabel: "",
    }));
  }, [flushLiveEntry]);

  const start = useCallback(async () => {
    if (wsRef.current || captureRef.current) return;
    isStoppingRef.current = false;

    setRuntime((prev) => ({
      ...prev,
      state: "requesting",
      error: null,
      liveOriginal: "",
      liveTranslated: "",
    }));

    let stream: MediaStream;
    let sourceLabel: string;

    try {
      if (id === "incoming") {
        const res = await requestSystemAudioStream();
        stream = res.stream;
        sourceLabel = res.label;
      } else {
        const res = await requestMicrophoneStream(micDeviceId || undefined);
        stream = res.stream;
        sourceLabel = res.label;
      }
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? id === "incoming"
            ? "Se canceló la captura de pantalla/audio. Vuelve a intentar y comparte Discord o la pestaña con audio."
            : "Permiso de micrófono denegado. Habilita el micrófono en el navegador."
          : err instanceof Error
          ? err.message
          : "No se pudo iniciar la captura de audio.";
      setRuntime((prev) => ({
        ...prev,
        state: "error",
        error: msg,
        level: 0,
      }));
      return;
    }

    if (isStoppingRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    setRuntime((prev) => ({
      ...prev,
      state: "connecting",
      sourceLabel,
      error: null,
    }));

    if (!playerRef.current) {
      playerRef.current = new PcmAudioPlayer();
    }
    playerRef.current.setVolume(volume);

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/translate`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (isStoppingRef.current) {
        ws.close();
        return;
      }
      ws.send(
        JSON.stringify({
          type: "start",
          targetLanguage,
          voiceName: voiceName !== "mirror" ? voiceName : undefined,
          playAudio: playAudioRef.current,
          glossary: glossary.map((g) => ({ source: g.source, target: g.target })),
        })
      );
    };

    ws.onmessage = (event) => {
      let msg: {
        type: string;
        state?: string;
        text?: string;
        data?: string;
        message?: string;
      };
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === "status") {
        if (msg.state === "live") {
          setRuntime((prev) => ({ ...prev, state: "live", error: null }));
        } else if (msg.state === "closed" && !isStoppingRef.current) {
          stop();
        }
        return;
      }

      if (msg.type === "error") {
        setRuntime((prev) => ({
          ...prev,
          state: "error",
          error: msg.message || "Error en la sesión de traducción en vivo.",
        }));
        if (captureRef.current) {
          captureRef.current.stop();
          captureRef.current = null;
        }
        return;
      }

      if (msg.type === "input_transcript" && msg.text) {
        if (!liveEntryIdRef.current) liveEntryIdRef.current = createId();
        liveOrigRef.current = `${liveOrigRef.current}${msg.text}`;
        setRuntime((prev) => ({ ...prev, liveOriginal: liveOrigRef.current.trim() }));
        scheduleFinalize();
        return;
      }

      if (msg.type === "output_transcript" && msg.text) {
        if (!liveEntryIdRef.current) liveEntryIdRef.current = createId();
        liveTransRef.current = `${liveTransRef.current}${msg.text}`;
        setRuntime((prev) => ({ ...prev, liveTranslated: liveTransRef.current.trim() }));
        scheduleFinalize();
        return;
      }

      if (msg.type === "turn_complete") {
        flushLiveEntry();
        return;
      }

      if (msg.type === "audio" && msg.data && playAudioRef.current) {
        playerRef.current?.enqueue(msg.data);
        return;
      }

      if (msg.type === "interrupted") {
        playerRef.current?.clear();
      }
    };

    ws.onerror = () => {
      if (isStoppingRef.current) return;
      setRuntime((prev) => ({
        ...prev,
        state: "error",
        error: "Se perdió la conexión WebSocket con el servidor de traducción.",
      }));
    };

    ws.onclose = () => {
      wsRef.current = null;
      if (!isStoppingRef.current) {
        if (captureRef.current) {
          captureRef.current.stop();
          captureRef.current = null;
        }
        flushLiveEntry();
        setRuntime((prev) =>
          prev.state === "error"
            ? prev
            : { ...prev, state: "idle", level: 0, sourceLabel: "" }
        );
      }
    };

    try {
      captureRef.current = await startPcmCapture({
        stream,
        sourceLabel,
        onPcmBase64: (base64) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "audio", data: base64 }));
          }
        },
        onLevel: (lvl) => {
          if (!ultraLightRef.current) {
            setRuntime((prev) => (Math.abs(prev.level - lvl) > 0.025 ? { ...prev, level: lvl } : prev));
          }
        },
        onEnded: () => {
          stop();
        },
        shouldTransmit: () => {
          if (id === "outgoing" && pttEnabledRef.current) {
            return pttHeldRef.current;
          }
          return true;
        },
      });
    } catch (err) {
      ws.close();
      setRuntime((prev) => ({
        ...prev,
        state: "error",
        error: err instanceof Error ? err.message : "No se pudo procesar el audio.",
      }));
    }
  }, [id, micDeviceId, targetLanguage, voiceName, glossary, volume, stop, flushLiveEntry, scheduleFinalize]);

  const setManualPtt = useCallback((active: boolean) => {
    pttHeldRef.current = active;
    setRuntime((prev) => ({ ...prev, pttActive: active }));
  }, []);

  const clearError = useCallback(() => {
    setRuntime((prev) => ({ ...prev, error: null, state: prev.state === "error" ? "idle" : prev.state }));
  }, []);

  useEffect(() => {
    return () => {
      isStoppingRef.current = true;
      if (finalizeTimerRef.current !== null) {
        window.clearTimeout(finalizeTimerRef.current);
      }
      captureRef.current?.stop();
      wsRef.current?.close();
      playerRef.current?.dispose();
    };
  }, []);

  return {
    runtime,
    start,
    stop,
    setManualPtt,
    clearError,
  };
}
