import {
  AudioPreferences,
  DEFAULT_AUDIO_PREFERENCES,
  DEFAULT_GLOSSARY,
  DEFAULT_OVERLAY_SETTINGS,
  GlossaryTerm,
  OverlaySettings,
} from "../types/translator";

const KEYS = {
  overlay: "subcomms:overlay:v1",
  audio: "subcomms:audio:v1",
  glossary: "subcomms:glossary:v1",
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return Array.isArray(fallback) ? (parsed as T) : { ...fallback, ...parsed };
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function loadOverlaySettings(): OverlaySettings {
  return readJson<OverlaySettings>(KEYS.overlay, DEFAULT_OVERLAY_SETTINGS);
}

export function saveOverlaySettings(settings: OverlaySettings): void {
  try {
    localStorage.setItem(KEYS.overlay, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAudioPreferences(): AudioPreferences {
  return readJson<AudioPreferences>(KEYS.audio, DEFAULT_AUDIO_PREFERENCES);
}

export function saveAudioPreferences(prefs: AudioPreferences): void {
  try {
    localStorage.setItem(KEYS.audio, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadGlossary(): GlossaryTerm[] {
  const result = readJson<GlossaryTerm[]>(KEYS.glossary, DEFAULT_GLOSSARY);
  return Array.isArray(result) ? result : DEFAULT_GLOSSARY;
}

export function saveGlossary(terms: GlossaryTerm[]): void {
  try {
    localStorage.setItem(KEYS.glossary, JSON.stringify(terms));
  } catch {
    // Ignore storage quota errors
  }
}
