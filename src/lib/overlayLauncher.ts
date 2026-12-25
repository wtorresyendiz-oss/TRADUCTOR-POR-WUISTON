import { OverlaySettings, TranscriptEntry } from "../types/translator";

export type OverlayLaunchMode = "doc-pip" | "canvas-pip" | "in-app";

export function isDocumentPipSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "documentPictureInPicture" in window &&
    typeof window.documentPictureInPicture?.requestWindow === "function"
  );
}

export function isVideoPipSupported(): boolean {
  return (
    typeof document !== "undefined" &&
    Boolean(document.pictureInPictureEnabled) &&
    typeof HTMLCanvasElement !== "undefined" &&
    "captureStream" in HTMLCanvasElement.prototype
  );
}

export function copyStylesToPipWindow(pipWindow: Window): void {
  const styleNodes = document.querySelectorAll('link[rel="stylesheet"], style');
  styleNodes.forEach((node) => {
    try {
      pipWindow.document.head.appendChild(node.cloneNode(true));
    } catch {
      // Ignore cross-origin stylesheet clone errors
    }
  });

  // Ensure crisp dark canvas inside PiP window
  pipWindow.document.documentElement.className = "dark";
  pipWindow.document.body.style.margin = "0";
  pipWindow.document.body.style.background = "#090C12";
  pipWindow.document.body.style.color = "#E6ECF5";
  pipWindow.document.body.style.overflow = "hidden";
  pipWindow.document.title = "SubComms Overlay";
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

/**
 * Fallback Canvas-to-Video Picture-in-Picture renderer for floating subtitles
 * when Document PiP is unavailable or restricted inside an embedded frame.
 * Redraws only when subtitles change (0% idle CPU).
 */
export class CanvasPipController {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private video: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private active = false;
  private onClose?: () => void;

  constructor(onClose?: () => void) {
    this.onClose = onClose;
    this.canvas = document.createElement("canvas");
    this.canvas.width = 640;
    this.canvas.height = 240;
    this.ctx = this.canvas.getContext("2d");

    this.video = document.createElement("video");
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.style.position = "fixed";
    this.video.style.width = "1px";
    this.video.style.height = "1px";
    this.video.style.opacity = "0";
    this.video.style.pointerEvents = "none";

    this.video.addEventListener("leavepictureinpicture", () => {
      this.active = false;
      this.cleanupStream();
      this.onClose?.();
    });
  }

  render(entries: TranscriptEntry[], settings: OverlaySettings): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = `rgba(11, 14, 20, ${Math.max(0.55, settings.opacity / 100)})`;
    ctx.fillRect(0, 0, w, h);

    // Subtle hairline border
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    const visible = entries.slice(-settings.maxLines);

    if (visible.length === 0) {
      ctx.fillStyle = "#93A0B4";
      ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("SubComms listo · esperando voz en Discord o micrófono", 28, h / 2);
      return;
    }

    const fontMap = { sm: 19, md: 22, lg: 26, xl: 30 };
    const mainPx = fontMap[settings.fontSize] || 22;
    const padX = 26;
    const maxWidth = w - padX * 2;
    let y = h - 24;

    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";

    for (let i = visible.length - 1; i >= 0; i--) {
      const entry = visible[i];
      const accent = entry.channel === "incoming" ? "#10B981" : "#60A5FA";
      const mainText = entry.translated || entry.original || "...";

      ctx.font = `600 ${mainPx}px "DM Sans", system-ui, sans-serif`;
      const mainLines = wrapLines(ctx, mainText, maxWidth, 2);

      for (let l = mainLines.length - 1; l >= 0; l--) {
        ctx.fillStyle = i === visible.length - 1 ? "#F8FAFC" : "rgba(226,232,240,0.78)";
        ctx.fillText(mainLines[l], padX, y);
        y -= mainPx * 1.24;
      }

      if (settings.showOriginal && entry.original && entry.translated) {
        ctx.font = '400 14px "DM Sans", system-ui, sans-serif';
        ctx.fillStyle = "rgba(147,160,180,0.85)";
        const origLines = wrapLines(ctx, entry.original, maxWidth, 1);
        if (origLines[0]) {
          ctx.fillText(origLines[0], padX, y + 2);
          y -= 18;
        }
      }

      if (settings.showChannelLabel) {
        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.fillStyle = accent;
        const label = entry.channel === "incoming" ? "EN → ES" : "ES → EN";
        ctx.fillText(label, padX, y + 2);
        y -= 16;
      }

      y -= 10;
      if (y < 24) break;
    }
  }

  async open(entries: TranscriptEntry[], settings: OverlaySettings): Promise<boolean> {
    if (!isVideoPipSupported()) return false;
    this.render(entries, settings);

    if (!this.video.isConnected) {
      document.body.appendChild(this.video);
    }

    this.stream = this.canvas.captureStream(1); // Ultra-low 1 FPS idle stream
    this.video.srcObject = this.stream;
    await this.video.play();
    await this.video.requestPictureInPicture();
    this.active = true;
    return true;
  }

  close(): void {
    if (document.pictureInPictureElement === this.video) {
      void document.exitPictureInPicture().catch(() => {});
    }
    this.active = false;
    this.cleanupStream();
  }

  isActive(): boolean {
    return this.active;
  }

  private cleanupStream(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    this.video.srcObject = null;
    if (this.video.isConnected) {
      this.video.remove();
    }
  }
}
