import { useEffect, useState } from "react";
import { GripHorizontal, Mic, MicOff, MonitorSpeaker, X } from "lucide-react";
import {
  ChannelRuntimeState,
  OverlaySettings,
  TranscriptEntry,
} from "../types/translator";

interface OverlayViewProps {
  entries: TranscriptEntry[];
  incoming: ChannelRuntimeState;
  outgoing: ChannelRuntimeState;
  settings: OverlaySettings;
  mode: "pip" | "floating" | "standalone" | "preview";
  onToggleIncoming?: () => void;
  onToggleOutgoing?: () => void;
  onClose?: () => void;
  onDragStart?: (e: React.PointerEvent<HTMLDivElement>) => void;
}

const FONT_SIZE_CLASSES = {
  sm: { main: "text-[13px] leading-snug", orig: "text-[11px] leading-tight" },
  md: { main: "text-[15px] leading-snug", orig: "text-[12px] leading-tight" },
  lg: { main: "text-[18px] leading-snug", orig: "text-[13px] leading-tight" },
  xl: { main: "text-[21px] leading-snug", orig: "text-[14px] leading-tight" },
} as const;

export function OverlayView({
  entries,
  incoming,
  outgoing,
  settings,
  mode,
  onToggleIncoming,
  onToggleOutgoing,
  onClose,
  onDragStart,
}: OverlayViewProps) {
  const [now, setNow] = useState(() => Date.now());

  // Tick only when fade-out is enabled and there are entries
  useEffect(() => {
    if (settings.fadeSeconds <= 0 || entries.length === 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [settings.fadeSeconds, entries.length]);

  const fadeMs = settings.fadeSeconds > 0 ? settings.fadeSeconds * 1000 : Infinity;

  const liveItems: TranscriptEntry[] = [];
  if (incoming.liveOriginal || incoming.liveTranslated) {
    liveItems.push({
      id: "__live_in",
      channel: "incoming",
      targetLanguage: "es",
      original: incoming.liveOriginal,
      translated: incoming.liveTranslated,
      timestamp: now,
      isLive: true,
    });
  }
  if (outgoing.liveOriginal || outgoing.liveTranslated) {
    liveItems.push({
      id: "__live_out",
      channel: "outgoing",
      targetLanguage: "en",
      original: outgoing.liveOriginal,
      translated: outgoing.liveTranslated,
      timestamp: now,
      isLive: true,
    });
  }

  const recentFinal = entries
    .filter((item) => mode === "preview" || now - item.timestamp < fadeMs)
    .slice(-Math.max(1, settings.maxLines - liveItems.length));

  const visible = [...recentFinal, ...liveItems].slice(-settings.maxLines);

  const font = FONT_SIZE_CLASSES[settings.fontSize];
  const bgAlpha = Math.max(0.35, Math.min(1, settings.opacity / 100));
  const isFullWindow = mode === "pip" || mode === "standalone";
  const incomingLive = incoming.state === "live" || incoming.state === "connecting";
  const outgoingLive = outgoing.state === "live" || outgoing.state === "connecting";

  return (
    <div
      style={{
        backgroundColor: `rgba(11, 14, 20, ${bgAlpha})`,
        width: isFullWindow ? "100%" : `${settings.widthPx}px`,
        height: isFullWindow ? "100%" : "auto",
      }}
      className={`group flex flex-col text-[#F8FAFC] ${
        isFullWindow
          ? "min-h-screen"
          : "rounded-xl border border-white/10 shadow-2xl shadow-black/50 backdrop-blur-md"
      }`}
    >
      {/* Compact control bar */}
      <div
        onPointerDown={onDragStart}
        className={`flex items-center justify-between gap-2 border-b border-white/[0.08] px-3 py-1.5 select-none ${
          mode === "floating" ? "cursor-move" : ""
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {mode === "floating" && (
            <GripHorizontal className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
          )}
          <span className="font-display text-xs font-semibold tracking-tight text-[#E6ECF5] whitespace-nowrap">
            SubComms
          </span>
          {(incomingLive || outgoingLive) && (
            <span className="flex items-center gap-1 font-mono text-[10px] text-[#93A0B4] whitespace-nowrap">
              <span aria-hidden="true">·</span>
              {incomingLive && <span className="text-emerald-400">EN→ES</span>}
              {incomingLive && outgoingLive && <span>/</span>}
              {outgoingLive && <span className="text-sky-400">ES→EN</span>}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleIncoming && (
            <button
              type="button"
              onClick={onToggleIncoming}
              title={incomingLive ? "Detener audio Discord" : "Capturar audio Discord"}
              className={`rounded p-1 transition-colors cursor-pointer ${
                incomingLive
                  ? "text-emerald-400 hover:bg-emerald-500/15"
                  : "text-[#64748B] hover:text-[#E6ECF5] hover:bg-white/5"
              }`}
            >
              <MonitorSpeaker className="h-3.5 w-3.5" />
            </button>
          )}
          {onToggleOutgoing && (
            <button
              type="button"
              onClick={onToggleOutgoing}
              title={outgoingLive ? "Silenciar micrófono" : "Activar micrófono"}
              className={`rounded p-1 transition-colors cursor-pointer ${
                outgoingLive
                  ? "text-sky-400 hover:bg-sky-500/15"
                  : "text-[#64748B] hover:text-[#E6ECF5] hover:bg-white/5"
              }`}
            >
              {outgoingLive ? (
                <Mic className="h-3.5 w-3.5" />
              ) : (
                <MicOff className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Cerrar overlay"
              className="rounded p-1 text-[#64748B] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Subtitle lines */}
      <div
        className={`flex flex-1 flex-col justify-end gap-2 px-3.5 py-3 ${
          isFullWindow ? "overflow-y-auto" : ""
        }`}
      >
        {visible.length === 0 ? (
          <p className="text-xs text-[#93A0B4]">
            Esperando voz en inglés o español...
          </p>
        ) : (
          visible.map((item) => {
            const isIncoming = item.channel === "incoming";
            return (
              <div key={item.id} className="min-w-0">
                <p
                  className={`${font.main} font-semibold text-[#F8FAFC] break-words drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]`}
                >
                  {settings.showChannelLabel && (
                    <span
                      className={`mr-2 font-mono text-[11px] font-medium ${
                        isIncoming ? "text-emerald-400" : "text-sky-400"
                      }`}
                    >
                      {isIncoming ? "EN→ES" : "ES→EN"}
                    </span>
                  )}
                  <span>{item.translated || item.original}</span>
                </p>
                {settings.showOriginal && item.original && item.translated && (
                  <p
                    className={`mt-0.5 ${font.orig} text-[#B2BDCE] break-words drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]`}
                  >
                    {item.original}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
