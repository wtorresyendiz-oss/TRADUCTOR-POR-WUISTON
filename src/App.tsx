/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Header } from "./components/Header";
import { TranslatorWorkspace } from "./components/TranslatorWorkspace";
import { OverlayStudio } from "./components/OverlayStudio";
import { GlossaryPanel } from "./components/GlossaryPanel";
import { OverlayView } from "./components/OverlayView";
import { useTranslatorChannel } from "./hooks/useTranslatorChannel";
import {
  CanvasPipController,
  copyStylesToPipWindow,
  isDocumentPipSupported,
  isVideoPipSupported,
} from "./lib/overlayLauncher";
import {
  loadAudioPreferences,
  loadGlossary,
  loadOverlaySettings,
  saveAudioPreferences,
  saveGlossary,
  saveOverlaySettings,
} from "./lib/storage";
import {
  AppView,
  AudioPreferences,
  GlossaryTerm,
  OverlaySettings,
  TranscriptEntry,
} from "./types/translator";

const MAX_HISTORY_ENTRIES = 150;

export default function App() {
  const isStandaloneOverlay = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("mode") === "overlay";
  }, []);

  const [activeView, setActiveView] = useState<AppView>("translator");
  const [overlaySettings, setOverlaySettings] = useState<OverlaySettings>(() =>
    loadOverlaySettings()
  );
  const [audioPrefs, setAudioPrefs] = useState<AudioPreferences>(() =>
    loadAudioPreferences()
  );
  const [glossary, setGlossary] = useState<GlossaryTerm[]>(() => loadGlossary());
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);

  // Overlay states
  const [inAppOverlayOpen, setInAppOverlayOpen] = useState(false);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [canvasPipActive, setCanvasPipActive] = useState(false);
  const [launchNotice, setLaunchNotice] = useState<string | null>(null);
  const [floatingPos, setFloatingPos] = useState<{ x: number; y: number } | null>(
    null
  );

  const canvasPipRef = useRef<CanvasPipController | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  // Check server health & API key availability once on boot
  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((res) => res.json())
      .then((data: { hasApiKey?: boolean }) => {
        if (active && typeof data.hasApiKey === "boolean") {
          setHasApiKey(data.hasApiKey);
        }
      })
      .catch(() => {
        if (active) setHasApiKey(null);
      });
    return () => {
      active = false;
    };
  }, []);

  // Persist user preferences in localStorage
  useEffect(() => {
    saveOverlaySettings(overlaySettings);
  }, [overlaySettings]);

  useEffect(() => {
    saveAudioPreferences(audioPrefs);
  }, [audioPrefs]);

  useEffect(() => {
    saveGlossary(glossary);
  }, [glossary]);

  const refreshMicDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMicDevices(devices.filter((d) => d.kind === "audioinput"));
    } catch {
      // Ignore enumerate failures before permission grant
    }
  }, []);

  useEffect(() => {
    void refreshMicDevices();
  }, [refreshMicDevices]);

  const appendEntry = useCallback((entry: TranscriptEntry) => {
    setEntries((prev) => {
      const next = [...prev, entry];
      return next.length > MAX_HISTORY_ENTRIES
        ? next.slice(-MAX_HISTORY_ENTRIES)
        : next;
    });
  }, []);

  // Channel 1: Discord / System audio (EN -> ES)
  const incomingChannel = useTranslatorChannel({
    id: "incoming",
    targetLanguage: "es",
    voiceName: audioPrefs.incomingVoice,
    playAudio: audioPrefs.incomingPlayAudio,
    volume: audioPrefs.incomingVolume,
    glossary,
    ultraLight: overlaySettings.ultraLight,
    onFinalEntry: appendEntry,
  });

  // Channel 2: User Microphone (ES -> EN)
  const outgoingChannel = useTranslatorChannel({
    id: "outgoing",
    targetLanguage: "en",
    voiceName: audioPrefs.outgoingVoice,
    playAudio: audioPrefs.outgoingPlayAudio,
    volume: audioPrefs.outgoingVolume,
    glossary,
    ultraLight: overlaySettings.ultraLight,
    micDeviceId: audioPrefs.micDeviceId,
    pttEnabled: audioPrefs.pttEnabled,
    pttKey: audioPrefs.pttKey,
    onFinalEntry: appendEntry,
  });

  // Keep Canvas PiP updated only when subtitles or settings change
  const combinedForCanvas = useMemo(() => {
    const out = [...entries];
    if (incomingChannel.runtime.liveOriginal || incomingChannel.runtime.liveTranslated) {
      out.push({
        id: "__live_in",
        channel: "incoming",
        targetLanguage: "es",
        original: incomingChannel.runtime.liveOriginal,
        translated: incomingChannel.runtime.liveTranslated,
        timestamp: Date.now(),
        isLive: true,
      });
    }
    if (outgoingChannel.runtime.liveOriginal || outgoingChannel.runtime.liveTranslated) {
      out.push({
        id: "__live_out",
        channel: "outgoing",
        targetLanguage: "en",
        original: outgoingChannel.runtime.liveOriginal,
        translated: outgoingChannel.runtime.liveTranslated,
        timestamp: Date.now(),
        isLive: true,
      });
    }
    return out;
  }, [
    entries,
    incomingChannel.runtime.liveOriginal,
    incomingChannel.runtime.liveTranslated,
    outgoingChannel.runtime.liveOriginal,
    outgoingChannel.runtime.liveTranslated,
  ]);

  useEffect(() => {
    if (canvasPipActive && canvasPipRef.current) {
      canvasPipRef.current.render(combinedForCanvas, overlaySettings);
    }
  }, [canvasPipActive, combinedForCanvas, overlaySettings]);

  const handleCloseFloatingOverlay = useCallback(() => {
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
    }
    setPipWindow(null);
    if (canvasPipRef.current?.isActive()) {
      canvasPipRef.current.close();
    }
    setCanvasPipActive(false);
    setInAppOverlayOpen(false);
  }, [pipWindow]);

  const handleLaunchFloatingOverlay = useCallback(async () => {
    if (pipWindow || canvasPipActive) {
      handleCloseFloatingOverlay();
      setLaunchNotice(null);
      return;
    }

    // 1. Try native Document Picture-in-Picture (true Always-On-Top OS window)
    if (isDocumentPipSupported() && window.documentPictureInPicture) {
      try {
        const win = await window.documentPictureInPicture.requestWindow({
          width: overlaySettings.widthPx,
          height: Math.min(340, Math.max(150, 72 + overlaySettings.maxLines * 64)),
        });
        copyStylesToPipWindow(win);
        win.addEventListener("pagehide", () => {
          setPipWindow(null);
        });
        setPipWindow(win);
        setInAppOverlayOpen(false);
        setLaunchNotice(
          "Ventana flotante abierta. Arrástrala a la esquina de tu pantalla sobre tu juego en modo ventana sin bordes."
        );
        return;
      } catch {
        // Blocked in sandboxed iframe or rejected; fall through to Canvas PiP
      }
    }

    // 2. Try lightweight Canvas Picture-in-Picture fallback
    if (isVideoPipSupported()) {
      try {
        if (!canvasPipRef.current) {
          canvasPipRef.current = new CanvasPipController(() => {
            setCanvasPipActive(false);
          });
        }
        const ok = await canvasPipRef.current.open(combinedForCanvas, overlaySettings);
        if (ok) {
          setCanvasPipActive(true);
          setInAppOverlayOpen(false);
          setLaunchNotice(
            "Ventana PiP ultraligera abierta. Arrástrala a la esquina que prefieras."
          );
          return;
        }
      } catch {
        // Fall through to in-app draggable corner overlay
      }
    }

    // 3. Fallback: in-app draggable corner overlay
    setFloatingPos(null);
    setInAppOverlayOpen(true);
    setLaunchNotice(
      "Se abrió el overlay integrado en esquina. Para fijarlo sobre otros programas de PC, abre el enlace compacto en Chrome o Edge."
    );
  }, [
    pipWindow,
    canvasPipActive,
    handleCloseFloatingOverlay,
    overlaySettings,
    combinedForCanvas,
  ]);

  // Clean up PiP on unmount
  useEffect(() => {
    return () => {
      pipWindow?.close();
      canvasPipRef.current?.close();
    };
  }, [pipWindow]);

  const handleToggleHeaderOverlay = useCallback(() => {
    if (pipWindow || canvasPipActive || inAppOverlayOpen) {
      handleCloseFloatingOverlay();
    } else {
      void handleLaunchFloatingOverlay();
    }
  }, [
    pipWindow,
    canvasPipActive,
    inAppOverlayOpen,
    handleCloseFloatingOverlay,
    handleLaunchFloatingOverlay,
  ]);

  const handleUpdateOverlaySettings = useCallback((patch: Partial<OverlaySettings>) => {
    setOverlaySettings((prev) => ({ ...prev, ...patch }));
    if (patch.corner) {
      setFloatingPos(null);
    }
  }, []);

  const handleUpdateAudioPrefs = useCallback((patch: Partial<AudioPreferences>) => {
    setAudioPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleExportEntries = useCallback(() => {
    if (entries.length === 0) return;
    const lines = entries.map((item) => {
      const time = new Date(item.timestamp).toLocaleTimeString("es-ES");
      const dir = item.channel === "incoming" ? "EN→ES" : "ES→EN";
      return `[${time}] ${dir} | ${item.translated || item.original}${
        item.original && item.translated ? `\n    Original: ${item.original}` : ""
      }`;
    });
    const blob = new Blob([lines.join("\n\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `subcomms-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }, [entries]);

  const toggleIncoming = useCallback(() => {
    if (
      incomingChannel.runtime.state === "live" ||
      incomingChannel.runtime.state === "connecting" ||
      incomingChannel.runtime.state === "requesting"
    ) {
      incomingChannel.stop();
    } else {
      void incomingChannel.start();
    }
  }, [incomingChannel]);

  const toggleOutgoing = useCallback(() => {
    if (
      outgoingChannel.runtime.state === "live" ||
      outgoingChannel.runtime.state === "connecting" ||
      outgoingChannel.runtime.state === "requesting"
    ) {
      outgoingChannel.stop();
    } else {
      void outgoingChannel.start();
    }
  }, [outgoingChannel]);

  // Draggable in-app corner overlay pointer handlers
  const handleFloatingDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const parent = e.currentTarget.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    dragOffsetRef.current = {
      dx: e.clientX - rect.left,
      dy: e.clientY - rect.top,
    };
    const onMove = (ev: PointerEvent) => {
      if (!dragOffsetRef.current) return;
      const x = Math.max(8, Math.min(window.innerWidth - rect.width - 8, ev.clientX - dragOffsetRef.current.dx));
      const y = Math.max(8, Math.min(window.innerHeight - rect.height - 8, ev.clientY - dragOffsetRef.current.dy));
      setFloatingPos({ x, y });
    };
    const onUp = () => {
      dragOffsetRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Standalone compact frameless overlay route (?mode=overlay)
  if (isStandaloneOverlay) {
    return (
      <div className="min-h-screen w-screen bg-[#0B0E14]">
        <OverlayView
          entries={entries}
          incoming={incomingChannel.runtime}
          outgoing={outgoingChannel.runtime}
          settings={overlaySettings}
          mode="standalone"
          onToggleIncoming={toggleIncoming}
          onToggleOutgoing={toggleOutgoing}
        />
      </div>
    );
  }

  const cornerClass =
    overlaySettings.corner === "top-left"
      ? "top-20 left-5"
      : overlaySettings.corner === "top-right"
      ? "top-20 right-5"
      : overlaySettings.corner === "bottom-right"
      ? "bottom-5 right-5"
      : "bottom-5 left-5";

  const overlayOpen = Boolean(pipWindow || canvasPipActive || inAppOverlayOpen);

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#E6ECF5] flex flex-col">
      <Header
        activeView={activeView}
        onSelectView={setActiveView}
        overlayOpen={overlayOpen}
        onToggleOverlay={handleToggleHeaderOverlay}
      />

      <main className="flex-1">
        {activeView === "translator" && (
          <TranslatorWorkspace
            incoming={incomingChannel.runtime}
            outgoing={outgoingChannel.runtime}
            entries={entries}
            audioPrefs={audioPrefs}
            ultraLight={overlaySettings.ultraLight}
            micDevices={micDevices}
            hasApiKey={hasApiKey}
            onStartIncoming={() => void incomingChannel.start()}
            onStopIncoming={incomingChannel.stop}
            onStartOutgoing={() => void outgoingChannel.start()}
            onStopOutgoing={outgoingChannel.stop}
            onClearIncomingError={incomingChannel.clearError}
            onClearOutgoingError={outgoingChannel.clearError}
            onManualPtt={outgoingChannel.setManualPtt}
            onUpdateAudioPrefs={handleUpdateAudioPrefs}
            onToggleUltraLight={() =>
              handleUpdateOverlaySettings({
                ultraLight: !overlaySettings.ultraLight,
              })
            }
            onClearEntries={() => setEntries([])}
            onExportEntries={handleExportEntries}
            onOpenOverlayStudio={() => setActiveView("overlay")}
            onRefreshMicDevices={() => void refreshMicDevices()}
          />
        )}

        {activeView === "overlay" && (
          <OverlayStudio
            settings={overlaySettings}
            entries={entries}
            incoming={incomingChannel.runtime}
            outgoing={outgoingChannel.runtime}
            floatingActive={Boolean(pipWindow || canvasPipActive)}
            inAppOverlayOpen={inAppOverlayOpen}
            launchNotice={launchNotice}
            onChangeSettings={handleUpdateOverlaySettings}
            onLaunchFloatingOverlay={() => void handleLaunchFloatingOverlay()}
            onToggleInAppOverlay={() => {
              setFloatingPos(null);
              setInAppOverlayOpen((prev) => !prev);
            }}
          />
        )}

        {activeView === "glossary" && (
          <GlossaryPanel terms={glossary} onChange={setGlossary} />
        )}
      </main>

      {/* In-app draggable corner overlay */}
      {inAppOverlayOpen && !pipWindow && !canvasPipActive && (
        <div
          className={`fixed z-50 max-w-[calc(100vw-24px)] ${
            floatingPos ? "" : cornerClass
          }`}
          style={
            floatingPos
              ? { left: `${floatingPos.x}px`, top: `${floatingPos.y}px` }
              : undefined
          }
        >
          <OverlayView
            entries={entries}
            incoming={incomingChannel.runtime}
            outgoing={outgoingChannel.runtime}
            settings={overlaySettings}
            mode="floating"
            onToggleIncoming={toggleIncoming}
            onToggleOutgoing={toggleOutgoing}
            onClose={() => setInAppOverlayOpen(false)}
            onDragStart={handleFloatingDragStart}
          />
        </div>
      )}

      {/* Document Picture-in-Picture always-on-top portal */}
      {pipWindow &&
        !pipWindow.closed &&
        createPortal(
          <OverlayView
            entries={entries}
            incoming={incomingChannel.runtime}
            outgoing={outgoingChannel.runtime}
            settings={overlaySettings}
            mode="pip"
            onToggleIncoming={toggleIncoming}
            onToggleOutgoing={toggleOutgoing}
            onClose={handleCloseFloatingOverlay}
          />,
          pipWindow.document.body
        )}
    </div>
  );
}
