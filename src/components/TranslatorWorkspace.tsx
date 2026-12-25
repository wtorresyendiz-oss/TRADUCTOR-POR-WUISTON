import { useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  Headphones,
  Mic,
  MicOff,
  MonitorSpeaker,
  Search,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  AudioPreferences,
  ChannelRuntimeState,
  PRESET_VOICES,
  TranscriptEntry,
} from "../types/translator";

interface TranslatorWorkspaceProps {
  incoming: ChannelRuntimeState;
  outgoing: ChannelRuntimeState;
  entries: TranscriptEntry[];
  audioPrefs: AudioPreferences;
  ultraLight: boolean;
  micDevices: MediaDeviceInfo[];
  hasApiKey: boolean | null;
  onStartIncoming: () => void;
  onStopIncoming: () => void;
  onStartOutgoing: () => void;
  onStopOutgoing: () => void;
  onClearIncomingError: () => void;
  onClearOutgoingError: () => void;
  onManualPtt: (active: boolean) => void;
  onUpdateAudioPrefs: (patch: Partial<AudioPreferences>) => void;
  onToggleUltraLight: () => void;
  onClearEntries: () => void;
  onExportEntries: () => void;
  onOpenOverlayStudio: () => void;
  onRefreshMicDevices: () => void;
}

type FeedFilter = "all" | "incoming" | "outgoing";

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatKeyCode(code: string): string {
  if (code === "Space") return "Espacio";
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  return code;
}

function stateLabel(state: ChannelRuntimeState["state"]): string {
  switch (state) {
    case "requesting":
      return "Esperando permiso...";
    case "connecting":
      return "Conectando...";
    case "live":
      return "En vivo";
    case "error":
      return "Error";
    default:
      return "Inactivo";
  }
}

export function TranslatorWorkspace({
  incoming,
  outgoing,
  entries,
  audioPrefs,
  ultraLight,
  micDevices,
  hasApiKey,
  onStartIncoming,
  onStopIncoming,
  onStartOutgoing,
  onStopOutgoing,
  onClearIncomingError,
  onClearOutgoingError,
  onManualPtt,
  onUpdateAudioPrefs,
  onToggleUltraLight,
  onClearEntries,
  onExportEntries,
  onOpenOverlayStudio,
  onRefreshMicDevices,
}: TranslatorWorkspaceProps) {
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [query, setQuery] = useState("");
  const [capturingPtt, setCapturingPtt] = useState(false);

  const anyLive =
    incoming.state === "live" ||
    incoming.state === "connecting" ||
    outgoing.state === "live" ||
    outgoing.state === "connecting";

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((item) => {
      if (filter !== "all" && item.channel !== filter) return false;
      if (!q) return true;
      return (
        item.translated.toLowerCase().includes(q) ||
        item.original.toLowerCase().includes(q)
      );
    });
  }, [entries, filter, query]);

  const handleToggleBoth = () => {
    if (anyLive) {
      onStopIncoming();
      onStopOutgoing();
    } else {
      onStartIncoming();
      onStartOutgoing();
    }
  };

  const handlePttKeyCapture = () => {
    setCapturingPtt(true);
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setCapturingPtt(false);
        window.removeEventListener("keydown", onKey, true);
        return;
      }
      onUpdateAudioPrefs({ pttKey: e.code });
      setCapturingPtt(false);
      window.removeEventListener("keydown", onKey, true);
    };
    window.addEventListener("keydown", onKey, true);
  };

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-8">
      {/* Page Title Row */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F8FAFC] sm:text-3xl">
            Traducción de voz en tiempo real
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[#93A0B4]">
            <span>Inglés ↔ Español</span>
            <span aria-hidden="true">·</span>
            <span>Discord y micrófono</span>
            <span aria-hidden="true">·</span>
            <span>Modo {ultraLight ? "ultra ligero activo" : "estándar"}</span>
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleUltraLight}
            className={`rounded-lg border px-3.5 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              ultraLight
                ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
                : "border-[#1F2735] bg-[#121721] text-[#93A0B4] hover:text-[#E6ECF5] hover:border-[#2C374B]"
            }`}
            title="Desactiva medidores de audio en pantalla para usar el mínimo CPU al jugar"
          >
            Modo ultra ligero: {ultraLight ? "Sí" : "No"}
          </button>

          <button
            type="button"
            onClick={handleToggleBoth}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              anyLive
                ? "border border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                : "bg-[#E6ECF5] text-[#0B0E14] hover:bg-white"
            }`}
          >
            {anyLive ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Detener todo</span>
              </>
            ) : (
              <>
                <Headphones className="h-4 w-4" />
                <span>Iniciar ambos canales</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Missing API Key Warning */}
      {hasApiKey === false && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3.5 text-sm text-amber-100"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="leading-relaxed">
            No se detectó la clave del servicio de traducción en el servidor. Configura{" "}
            <span className="font-mono text-xs text-amber-200">GEMINI_API_KEY</span> en el
            panel de <strong className="font-semibold">Settings &gt; Secrets</strong> para
            iniciar la traducción en vivo.
          </p>
        </div>
      )}

      {/* Dual Channel Controls */}
      <div className="mb-8 grid grid-cols-1 gap-5 lg:grid-cols-2 items-stretch">
        {/* Incoming: Discord / System EN -> ES */}
        <section className="flex flex-col rounded-xl border border-[#1F2735] bg-[#121721] p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-[#93A0B4]">
                <span className="font-mono text-emerald-400">EN → ES</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  {incoming.state === "live" && (
                    <span
                      className="h-2 w-2 rounded-full bg-emerald-400"
                      aria-hidden="true"
                    />
                  )}
                  <span>{stateLabel(incoming.state)}</span>
                </span>
              </div>
              <h2 className="mt-1 font-display text-lg font-semibold text-[#F1F5F9]">
                Audio de Discord o PC
              </h2>
              <p className="mt-1 text-sm text-[#93A0B4]">
                Escucha lo que dicen tus amigos en inglés y muéstralo traducido al español.
              </p>
            </div>

            <button
              type="button"
              onClick={
                incoming.state === "live" ||
                incoming.state === "connecting" ||
                incoming.state === "requesting"
                  ? onStopIncoming
                  : onStartIncoming
              }
              className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                incoming.state === "live" || incoming.state === "connecting"
                  ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                  : "bg-emerald-500 text-[#06120D] hover:bg-emerald-400"
              }`}
            >
              {incoming.state === "live" ||
              incoming.state === "connecting" ||
              incoming.state === "requesting" ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Detener</span>
                </>
              ) : (
                <>
                  <MonitorSpeaker className="h-4 w-4" />
                  <span>Capturar audio</span>
                </>
              )}
            </button>
          </div>

          {/* Active source line */}
          {incoming.sourceLabel && (
            <p className="mt-3 truncate text-xs text-[#93A0B4]">
              Fuente: <span className="text-[#E6ECF5]">{incoming.sourceLabel}</span>
            </p>
          )}

          {/* Compositor-only level meter */}
          {!ultraLight && (
            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#1C2433]">
              <div
                className="h-full origin-left bg-emerald-400 transition-transform duration-75 will-change-transform"
                style={{ transform: `scaleX(${incoming.state === "live" ? Math.max(0.02, incoming.level) : 0})` }}
              />
            </div>
          )}

          {incoming.error && (
            <div className="mt-4 flex items-start justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
              <span>{incoming.error}</span>
              <button
                type="button"
                onClick={onClearIncomingError}
                className="shrink-0 text-rose-300 hover:text-white cursor-pointer"
                aria-label="Cerrar aviso"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="mt-auto pt-5">
            <div className="border-t border-[#1F2735] pt-4 flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() =>
                  onUpdateAudioPrefs({
                    incomingPlayAudio: !audioPrefs.incomingPlayAudio,
                  })
                }
                className="inline-flex items-center gap-2 text-sm text-[#E6ECF5] hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-sm"
              >
                {audioPrefs.incomingPlayAudio ? (
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#64748B]" />
                )}
                <span>
                  {audioPrefs.incomingPlayAudio
                    ? "Voz traducida activa"
                    : "Solo subtítulos"}
                </span>
              </button>

              {audioPrefs.incomingPlayAudio && (
                <div className="flex items-center gap-3">
                  <select
                    value={audioPrefs.incomingVoice}
                    onChange={(e) =>
                      onUpdateAudioPrefs({ incomingVoice: e.target.value })
                    }
                    aria-label="Voz traducida entrante"
                    className="rounded-md border border-[#263144] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E6ECF5] focus:border-emerald-500 focus:outline-none"
                  >
                    {PRESET_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={audioPrefs.incomingVolume}
                      onChange={(e) =>
                        onUpdateAudioPrefs({
                          incomingVolume: Number(e.target.value),
                        })
                      }
                      className="subcomms-slider w-20"
                      aria-label="Volumen voz entrante"
                    />
                    <span className="font-mono text-xs text-[#93A0B4] tabular-nums w-8 text-right">
                      {audioPrefs.incomingVolume}%
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Outgoing: Microphone ES -> EN */}
        <section className="flex flex-col rounded-xl border border-[#1F2735] bg-[#121721] p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-[#93A0B4]">
                <span className="font-mono text-sky-400">ES → EN</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  {outgoing.state === "live" && (
                    <span
                      className="h-2 w-2 rounded-full bg-sky-400"
                      aria-hidden="true"
                    />
                  )}
                  <span>{stateLabel(outgoing.state)}</span>
                </span>
              </div>
              <h2 className="mt-1 font-display text-lg font-semibold text-[#F1F5F9]">
                Tu micrófono
              </h2>
              <p className="mt-1 text-sm text-[#93A0B4]">
                Traduce lo que dices en español al inglés al instante con subtítulos o voz.
              </p>
            </div>

            <button
              type="button"
              onClick={
                outgoing.state === "live" ||
                outgoing.state === "connecting" ||
                outgoing.state === "requesting"
                  ? onStopOutgoing
                  : onStartOutgoing
              }
              className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                outgoing.state === "live" || outgoing.state === "connecting"
                  ? "border border-sky-500/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25"
                  : "bg-sky-500 text-[#07111F] hover:bg-sky-400"
              }`}
            >
              {outgoing.state === "live" ||
              outgoing.state === "connecting" ||
              outgoing.state === "requesting" ? (
                <>
                  <MicOff className="h-4 w-4" />
                  <span>Detener</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  <span>Activar mic</span>
                </>
              )}
            </button>
          </div>

          {/* Microphone Device Picker + PTT */}
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <select
              value={audioPrefs.micDeviceId}
              onFocus={onRefreshMicDevices}
              onChange={(e) =>
                onUpdateAudioPrefs({ micDeviceId: e.target.value })
              }
              aria-label="Seleccionar micrófono"
              className="max-w-[260px] flex-1 truncate rounded-md border border-[#263144] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E6ECF5] focus:border-sky-500 focus:outline-none"
            >
              <option value="">Micrófono predeterminado del sistema</option>
              {micDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Micrófono ${d.deviceId.slice(0, 6)}`}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                onUpdateAudioPrefs({ pttEnabled: !audioPrefs.pttEnabled })
              }
              className={`rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                audioPrefs.pttEnabled
                  ? "border-sky-500/50 bg-sky-500/15 text-sky-200"
                  : "border-[#263144] bg-[#0B0E14] text-[#93A0B4] hover:text-[#E6ECF5]"
              }`}
            >
              Pulsar para hablar: {audioPrefs.pttEnabled ? "Sí" : "No"}
            </button>

            {audioPrefs.pttEnabled && (
              <>
                <button
                  type="button"
                  onClick={handlePttKeyCapture}
                  className="rounded-md border border-[#263144] bg-[#0B0E14] px-2.5 py-1.5 font-mono text-xs text-[#E6ECF5] hover:border-sky-500 cursor-pointer"
                >
                  {capturingPtt ? "Pulsa tecla..." : formatKeyCode(audioPrefs.pttKey)}
                </button>
                <button
                  type="button"
                  onPointerDown={() => onManualPtt(true)}
                  onPointerUp={() => onManualPtt(false)}
                  onPointerLeave={() => onManualPtt(false)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    outgoing.pttActive
                      ? "bg-sky-500 text-[#07111F]"
                      : "border border-[#263144] bg-[#171D29] text-[#E6ECF5]"
                  }`}
                >
                  {outgoing.pttActive ? "Transmitiendo" : "Mantén"}
                </button>
              </>
            )}
          </div>

          {!ultraLight && (
            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#1C2433]">
              <div
                className="h-full origin-left bg-sky-400 transition-transform duration-75 will-change-transform"
                style={{
                  transform: `scaleX(${
                    outgoing.state === "live" &&
                    (!audioPrefs.pttEnabled || outgoing.pttActive)
                      ? Math.max(0.02, outgoing.level)
                      : 0
                  })`,
                }}
              />
            </div>
          )}

          {outgoing.error && (
            <div className="mt-4 flex items-start justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
              <span>{outgoing.error}</span>
              <button
                type="button"
                onClick={onClearOutgoingError}
                className="shrink-0 text-rose-300 hover:text-white cursor-pointer"
                aria-label="Cerrar aviso"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="mt-auto pt-5">
            <div className="border-t border-[#1F2735] pt-4 flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() =>
                  onUpdateAudioPrefs({
                    outgoingPlayAudio: !audioPrefs.outgoingPlayAudio,
                  })
                }
                className="inline-flex items-center gap-2 text-sm text-[#E6ECF5] hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-sm"
              >
                {audioPrefs.outgoingPlayAudio ? (
                  <Volume2 className="h-4 w-4 text-sky-400" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#64748B]" />
                )}
                <span>
                  {audioPrefs.outgoingPlayAudio
                    ? "Voz traducida activa"
                    : "Solo subtítulos"}
                </span>
              </button>

              {audioPrefs.outgoingPlayAudio && (
                <div className="flex items-center gap-3">
                  <select
                    value={audioPrefs.outgoingVoice}
                    onChange={(e) =>
                      onUpdateAudioPrefs({ outgoingVoice: e.target.value })
                    }
                    aria-label="Voz traducida saliente"
                    className="rounded-md border border-[#263144] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E6ECF5] focus:border-sky-500 focus:outline-none"
                  >
                    {PRESET_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={audioPrefs.outgoingVolume}
                      onChange={(e) =>
                        onUpdateAudioPrefs({
                          outgoingVolume: Number(e.target.value),
                        })
                      }
                      className="subcomms-slider w-20"
                      aria-label="Volumen voz saliente"
                    />
                    <span className="font-mono text-xs text-[#93A0B4] tabular-nums w-8 text-right">
                      {audioPrefs.outgoingVolume}%
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Live Transcript Feed */}
      <section className="rounded-xl border border-[#1F2735] bg-[#121721]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1F2735] px-5 py-3.5">
          <div className="flex items-center gap-1 rounded-lg bg-[#0B0E14] p-1">
            {(
              [
                { id: "all", label: "Todos" },
                { id: "incoming", label: "EN → ES" },
                { id: "outgoing", label: "ES → EN" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  filter === tab.id
                    ? "bg-[#1C2433] text-[#F8FAFC]"
                    : "text-[#93A0B4] hover:text-[#E6ECF5]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar frase..."
                className="w-44 rounded-lg border border-[#1F2735] bg-[#0B0E14] py-1.5 pl-8 pr-3 text-xs text-[#E6ECF5] placeholder:text-[#64748B] focus:border-emerald-500 focus:outline-none sm:w-56"
              />
            </div>

            <span className="font-mono text-xs text-[#64748B] tabular-nums">
              {filteredEntries.length} líneas
            </span>

            <button
              type="button"
              onClick={onExportEntries}
              disabled={entries.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2735] px-2.5 py-1.5 text-xs font-medium text-[#93A0B4] hover:text-[#E6ECF5] hover:border-[#2C374B] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar</span>
            </button>

            <button
              type="button"
              onClick={onClearEntries}
              disabled={entries.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F2735] px-2.5 py-1.5 text-xs font-medium text-[#93A0B4] hover:text-rose-300 hover:border-rose-500/30 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Limpiar</span>
            </button>
          </div>
        </div>

        {/* Feed rows */}
        <div className="max-h-[420px] min-h-[260px] overflow-y-auto divide-y divide-[#1A2130]">
          {filteredEntries.length === 0 &&
          !incoming.liveOriginal &&
          !incoming.liveTranslated &&
          !outgoing.liveOriginal &&
          !outgoing.liveTranslated ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <p className="font-display text-base font-semibold text-[#E6ECF5]">
                Listo para traducir tu partida
              </p>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#93A0B4]">
                Pulsa <strong className="text-[#E6ECF5]">Capturar audio</strong> para
                tomar la voz de Discord (marca la casilla{" "}
                <span className="text-[#E6ECF5]">Compartir audio</span> en el selector)
                o activa tu micrófono para traducir tus frases al inglés.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onStartIncoming}
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-[#06120D] hover:bg-emerald-400 cursor-pointer"
                >
                  Capturar audio de Discord
                </button>
                <button
                  type="button"
                  onClick={onOpenOverlayStudio}
                  className="rounded-lg border border-[#263144] bg-[#0B0E14] px-4 py-2 text-sm font-medium text-[#E6ECF5] hover:border-[#3A4A66] cursor-pointer"
                >
                  Configurar overlay de esquina
                </button>
              </div>
            </div>
          ) : (
            <>
              {filteredEntries.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 gap-1.5 px-5 py-3 sm:grid-cols-[84px_68px_1fr] sm:gap-4 sm:items-baseline"
                >
                  <span className="font-mono text-xs text-[#64748B] tabular-nums">
                    {formatTime(item.timestamp)}
                  </span>
                  <span
                    className={`font-mono text-xs font-medium whitespace-nowrap ${
                      item.channel === "incoming"
                        ? "text-emerald-400"
                        : "text-sky-400"
                    }`}
                  >
                    {item.channel === "incoming" ? "EN → ES" : "ES → EN"}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium leading-snug text-[#F8FAFC]">
                      {item.translated || item.original}
                    </p>
                    {item.original && item.translated && (
                      <p className="mt-0.5 text-xs text-[#93A0B4]">
                        {item.original}
                      </p>
                    )}
                  </div>
                </div>
              ))}

              {/* Active live incoming turn */}
              {(incoming.liveOriginal || incoming.liveTranslated) &&
                (filter === "all" || filter === "incoming") && (
                  <div className="grid grid-cols-1 gap-1.5 bg-emerald-500/[0.04] px-5 py-3 sm:grid-cols-[84px_68px_1fr] sm:gap-4 sm:items-baseline">
                    <span className="font-mono text-xs text-emerald-400 tabular-nums">
                      Ahora
                    </span>
                    <span className="font-mono text-xs font-medium text-emerald-400 whitespace-nowrap">
                      EN → ES
                    </span>
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium leading-snug text-[#F8FAFC]">
                        {incoming.liveTranslated || incoming.liveOriginal}
                      </p>
                      {incoming.liveOriginal && incoming.liveTranslated && (
                        <p className="mt-0.5 text-xs text-[#93A0B4]">
                          {incoming.liveOriginal}
                        </p>
                      )}
                    </div>
                  </div>
                )}

              {/* Active live outgoing turn */}
              {(outgoing.liveOriginal || outgoing.liveTranslated) &&
                (filter === "all" || filter === "outgoing") && (
                  <div className="grid grid-cols-1 gap-1.5 bg-sky-500/[0.04] px-5 py-3 sm:grid-cols-[84px_68px_1fr] sm:gap-4 sm:items-baseline">
                    <span className="font-mono text-xs text-sky-400 tabular-nums">
                      Ahora
                    </span>
                    <span className="font-mono text-xs font-medium text-sky-400 whitespace-nowrap">
                      ES → EN
                    </span>
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium leading-snug text-[#F8FAFC]">
                        {outgoing.liveTranslated || outgoing.liveOriginal}
                      </p>
                      {outgoing.liveOriginal && outgoing.liveTranslated && (
                        <p className="mt-0.5 text-xs text-[#93A0B4]">
                          {outgoing.liveOriginal}
                        </p>
                      )}
                    </div>
                  </div>
                )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
