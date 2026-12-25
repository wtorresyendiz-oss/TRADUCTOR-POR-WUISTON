import { useState } from "react";
import { Check, Copy, ExternalLink, Layers, PictureInPicture2 } from "lucide-react";
import {
  ChannelRuntimeState,
  OverlayCorner,
  OverlayFontSize,
  OverlaySettings,
  TranscriptEntry,
} from "../types/translator";
import { isDocumentPipSupported, isVideoPipSupported } from "../lib/overlayLauncher";
import { OverlayView } from "./OverlayView";

interface OverlayStudioProps {
  settings: OverlaySettings;
  entries: TranscriptEntry[];
  incoming: ChannelRuntimeState;
  outgoing: ChannelRuntimeState;
  floatingActive: boolean;
  inAppOverlayOpen: boolean;
  launchNotice: string | null;
  onChangeSettings: (patch: Partial<OverlaySettings>) => void;
  onLaunchFloatingOverlay: () => void;
  onToggleInAppOverlay: () => void;
}

const CORNERS: Array<{ id: OverlayCorner; label: string }> = [
  { id: "top-left", label: "Superior izq." },
  { id: "top-right", label: "Superior der." },
  { id: "bottom-left", label: "Inferior izq." },
  { id: "bottom-right", label: "Inferior der." },
];

const FONT_SIZES: Array<{ id: OverlayFontSize; label: string }> = [
  { id: "sm", label: "S" },
  { id: "md", label: "M" },
  { id: "lg", label: "L" },
  { id: "xl", label: "XL" },
];

const EXAMPLE_ENTRIES: TranscriptEntry[] = [
  {
    id: "ex-1",
    channel: "incoming",
    targetLanguage: "es",
    original: "Watch flank, one shot behind truck.",
    translated: "Cuidado el flanco, uno a un toque detrás del camión.",
    timestamp: Date.now() - 4000,
    isLive: false,
  },
  {
    id: "ex-2",
    channel: "outgoing",
    targetLanguage: "en",
    original: "Voy a rotar a medio en dos segundos.",
    translated: "I'm rotating mid in two seconds.",
    timestamp: Date.now() - 1000,
    isLive: false,
  },
];

function cornerPositionClass(corner: OverlayCorner): string {
  switch (corner) {
    case "top-left":
      return "top-4 left-4";
    case "top-right":
      return "top-4 right-4";
    case "bottom-right":
      return "bottom-4 right-4";
    default:
      return "bottom-4 left-4";
  }
}

export function OverlayStudio({
  settings,
  entries,
  incoming,
  outgoing,
  floatingActive,
  inAppOverlayOpen,
  launchNotice,
  onChangeSettings,
  onLaunchFloatingOverlay,
  onToggleInAppOverlay,
}: OverlayStudioProps) {
  const [copied, setCopied] = useState(false);

  const previewEntries = entries.length > 0 ? entries : EXAMPLE_ENTRIES;
  const showingExample = entries.length === 0;
  const docPip = isDocumentPipSupported();
  const vidPip = isVideoPipSupported();
  const standaloneUrl = `${window.location.origin}/?mode=overlay`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(standaloneUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-8">
      {/* Header Row */}
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F8FAFC] sm:text-3xl">
            Configuración del overlay
          </h1>
          <p className="mt-1.5 text-sm text-[#93A0B4]">
            Ubica los subtítulos en una esquina de tu monitor mientras juegas con amigos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleInAppOverlay}
            className="inline-flex items-center gap-2 rounded-lg border border-[#263144] bg-[#121721] px-4 py-2 text-sm font-medium text-[#E6ECF5] hover:border-[#3A4A66] whitespace-nowrap cursor-pointer"
          >
            <Layers className="h-4 w-4" />
            <span>{inAppOverlayOpen ? "Ocultar en pantalla" : "Probar en esquina"}</span>
          </button>

          <button
            type="button"
            onClick={onLaunchFloatingOverlay}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-[#06120D] hover:bg-emerald-400 whitespace-nowrap cursor-pointer"
          >
            <PictureInPicture2 className="h-4 w-4" />
            <span>
              {floatingActive ? "Cerrar ventana flotante" : "Abrir ventana flotante"}
            </span>
          </button>
        </div>
      </div>

      {launchNotice && (
        <div className="mb-6 rounded-xl border border-[#263144] bg-[#121721] px-4 py-3 text-sm text-[#E6ECF5]">
          {launchNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px] items-start">
        {/* Interactive corner preview */}
        <section className="rounded-xl border border-[#1F2735] bg-[#121721] p-4">
          <div className="mb-3 flex items-center justify-between gap-2 text-xs text-[#93A0B4]">
            <span>
              Vista previa de pantalla (16:9)
              {showingExample && " · Ejemplo visual del overlay"}
            </span>
            <span className="font-mono tabular-nums">{settings.widthPx} px</span>
          </div>

          <div
            className="relative aspect-video w-full overflow-hidden rounded-lg border border-[#1F2735] bg-[#070A0F]"
            style={{
              backgroundImage:
                "radial-gradient(circle at 28% 35%, rgba(16,185,129,0.08), transparent 45%), radial-gradient(circle at 75% 70%, rgba(59,130,246,0.07), transparent 45%)",
            }}
          >
            {/* Subtle corner guides */}
            <div className="pointer-events-none absolute inset-4 rounded border border-dashed border-white/[0.06]" />

            {/* Subtle screen crosshair cue */}
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-6 w-px -translate-x-1/2 -translate-y-1/2 bg-white/[0.06]" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-px w-6 -translate-x-1/2 -translate-y-1/2 bg-white/[0.06]" />

            <div
              className={`absolute max-w-[90%] transition-all duration-150 ${cornerPositionClass(
                settings.corner
              )}`}
            >
              <OverlayView
                entries={previewEntries}
                incoming={incoming}
                outgoing={outgoing}
                settings={{
                  ...settings,
                  widthPx: Math.min(settings.widthPx, 420),
                }}
                mode="preview"
              />
            </div>
          </div>

          {/* Standalone URL note for PC pinning */}
          <div className="mt-4 flex flex-col gap-3 border-t border-[#1F2735] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#E6ECF5]">
                Compatibilidad de ventana siempre visible
              </p>
              <p className="mt-0.5 text-xs text-[#93A0B4]">
                {docPip
                  ? "Document PiP disponible: se abrirá sobre juegos en modo ventana o sin bordes."
                  : vidPip
                  ? "Se usará ventana PiP de vídeo ultraligera para mantener los subtítulos visibles."
                  : "Usa el overlay integrado o abre el enlace compacto en Chrome/Edge."}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#263144] bg-[#0B0E14] px-3 py-1.5 text-xs font-medium text-[#E6ECF5] hover:border-[#3A4A66] whitespace-nowrap cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar enlace</span>
                  </>
                )}
              </button>

              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#263144] bg-[#0B0E14] px-3 py-1.5 text-xs font-medium text-[#93A0B4] hover:text-[#E6ECF5] hover:border-[#3A4A66] whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Compacta</span>
              </a>
            </div>
          </div>
        </section>

        {/* Controls sidebar */}
        <section className="rounded-xl border border-[#1F2735] bg-[#121721] p-5 space-y-5">
          {/* Corner picker */}
          <div>
            <label className="mb-2 block text-xs font-medium text-[#93A0B4]">
              Esquina inicial
            </label>
            <div className="grid grid-cols-2 gap-2">
              {CORNERS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onChangeSettings({ corner: c.id })}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    settings.corner === c.id
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                      : "border-[#1F2735] bg-[#0B0E14] text-[#93A0B4] hover:text-[#E6ECF5]"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Opacity */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="text-[#93A0B4]">Opacidad del fondo</span>
              <span className="font-mono text-[#E6ECF5] tabular-nums">
                {settings.opacity}%
              </span>
            </div>
            <input
              type="range"
              min={40}
              max={100}
              value={settings.opacity}
              onChange={(e) => onChangeSettings({ opacity: Number(e.target.value) })}
              className="subcomms-slider w-full"
            />
          </div>

          {/* Width */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="text-[#93A0B4]">Ancho del overlay</span>
              <span className="font-mono text-[#E6ECF5] tabular-nums">
                {settings.widthPx} px
              </span>
            </div>
            <input
              type="range"
              min={300}
              max={600}
              step={10}
              value={settings.widthPx}
              onChange={(e) => onChangeSettings({ widthPx: Number(e.target.value) })}
              className="subcomms-slider w-full"
            />
          </div>

          {/* Font size */}
          <div>
            <label className="mb-2 block text-xs font-medium text-[#93A0B4]">
              Tamaño de texto
            </label>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0B0E14] p-1">
              {FONT_SIZES.map((fs) => (
                <button
                  key={fs.id}
                  type="button"
                  onClick={() => onChangeSettings({ fontSize: fs.id })}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    settings.fontSize === fs.id
                      ? "bg-[#1C2433] text-[#F8FAFC]"
                      : "text-[#93A0B4] hover:text-[#E6ECF5]"
                  }`}
                >
                  {fs.label}
                </button>
              ))}
            </div>
          </div>

          {/* Max lines */}
          <div>
            <label className="mb-2 block text-xs font-medium text-[#93A0B4]">
              Líneas visibles
            </label>
            <div className="grid grid-cols-5 gap-1 rounded-lg bg-[#0B0E14] p-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onChangeSettings({ maxLines: n })}
                  className={`rounded-md py-1.5 font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    settings.maxLines === n
                      ? "bg-[#1C2433] text-[#F8FAFC]"
                      : "text-[#93A0B4] hover:text-[#E6ECF5]"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Auto fade */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="text-[#93A0B4]">Ocultar frases tras</span>
              <span className="font-mono text-[#E6ECF5] tabular-nums">
                {settings.fadeSeconds === 0 ? "Nunca" : `${settings.fadeSeconds} s`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={30}
              step={2}
              value={settings.fadeSeconds}
              onChange={(e) => onChangeSettings({ fadeSeconds: Number(e.target.value) })}
              className="subcomms-slider w-full"
            />
          </div>

          {/* Checkboxes */}
          <div className="space-y-3 border-t border-[#1F2735] pt-4 text-sm">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-[#E6ECF5]">Mostrar texto original</span>
              <input
                type="checkbox"
                checked={settings.showOriginal}
                onChange={(e) => onChangeSettings({ showOriginal: e.target.checked })}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-[#E6ECF5]">Mostrar etiqueta EN→ES / ES→EN</span>
              <input
                type="checkbox"
                checked={settings.showChannelLabel}
                onChange={(e) =>
                  onChangeSettings({ showChannelLabel: e.target.checked })
                }
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-[#E6ECF5]">Modo ultra ligero</span>
              <input
                type="checkbox"
                checked={settings.ultraLight}
                onChange={(e) => onChangeSettings({ ultraLight: e.target.checked })}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
}
