export type ChannelId = "incoming" | "outgoing";

export type TargetLanguage = "es" | "en";

export type ConnectionState = "idle" | "requesting" | "connecting" | "live" | "error";

export type OverlayCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export type OverlayFontSize = "sm" | "md" | "lg" | "xl";

export type AppView = "translator" | "overlay" | "glossary";

export interface TranscriptEntry {
  id: string;
  channel: ChannelId;
  targetLanguage: TargetLanguage;
  original: string;
  translated: string;
  timestamp: number;
  isLive: boolean;
}

export interface GlossaryTerm {
  id: string;
  source: string; // English callout
  target: string; // Spanish equivalent
}

export interface OverlaySettings {
  corner: OverlayCorner;
  offsetX: number;
  offsetY: number;
  opacity: number; // 40..100
  fontSize: OverlayFontSize;
  maxLines: number; // 1..5
  showOriginal: boolean;
  showChannelLabel: boolean;
  fadeSeconds: number; // 0 = never fade, 4..30 seconds
  widthPx: number; // 300..620
  ultraLight: boolean; // Disables rAF meters & extra animations
}

export interface AudioPreferences {
  micDeviceId: string;
  incomingPlayAudio: boolean;
  incomingVolume: number; // 0..100
  incomingVoice: string; // "mirror" or preset name
  outgoingPlayAudio: boolean;
  outgoingVolume: number; // 0..100
  outgoingVoice: string;
  pttEnabled: boolean;
  pttKey: string; // KeyboardEvent.code e.g. "KeyV" or "Space"
}

export interface ChannelRuntimeState {
  id: ChannelId;
  state: ConnectionState;
  error: string | null;
  level: number; // 0..1 (only updated if not ultraLight)
  liveOriginal: string;
  liveTranslated: string;
  sourceLabel: string;
  pttActive: boolean;
}

export const PRESET_VOICES: Array<{ id: string; label: string; note: string }> = [
  { id: "mirror", label: "Espejo (original)", note: "Imita la voz de quien habla" },
  { id: "Zephyr", label: "Zephyr", note: "Neutral y clara" },
  { id: "Kore", label: "Kore", note: "Femenina suave" },
  { id: "Puck", label: "Puck", note: "Juvenil ágil" },
  { id: "Charon", label: "Charon", note: "Grave calmada" },
  { id: "Fenrir", label: "Fenrir", note: "Grave enérgica" },
];

export const DEFAULT_OVERLAY_SETTINGS: OverlaySettings = {
  corner: "bottom-left",
  offsetX: 20,
  offsetY: 20,
  opacity: 86,
  fontSize: "md",
  maxLines: 3,
  showOriginal: true,
  showChannelLabel: true,
  fadeSeconds: 12,
  widthPx: 420,
  ultraLight: false,
};

export const DEFAULT_AUDIO_PREFERENCES: AudioPreferences = {
  micDeviceId: "",
  incomingPlayAudio: false,
  incomingVolume: 75,
  incomingVoice: "mirror",
  outgoingPlayAudio: false,
  outgoingVolume: 75,
  outgoingVoice: "mirror",
  pttEnabled: false,
  pttKey: "KeyV",
};

export const DEFAULT_GLOSSARY: GlossaryTerm[] = [
  { id: "g-1", source: "one shot", target: "a un toque" },
  { id: "g-2", source: "push", target: "empuja / entra" },
  { id: "g-3", source: "flank", target: "flanco / por atrás" },
  { id: "g-4", source: "healer", target: "curador" },
  { id: "g-5", source: "eco round", target: "ronda económica" },
  { id: "g-6", source: "revive", target: "revíveme" },
  { id: "g-7", source: "mid", target: "medio" },
  { id: "g-8", source: "rotate", target: "rota" },
];
