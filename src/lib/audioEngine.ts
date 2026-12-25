/**
 * Lightweight 16kHz PCM capture and 24kHz gapless PCM playback engine.
 * Runs resampling and framing inside an AudioWorklet (with ScriptProcessor fallback)
 * to keep CPU usage minimal while gaming.
 */

const WORKLET_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = [];
    this._targetChunk = 2048; // ~128ms at 16kHz
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) return true;
    const channel = input[0];
    for (let i = 0; i < channel.length; i++) {
      this._buffer.push(channel[i]);
    }
    if (this._buffer.length >= this._targetChunk) {
      const chunk = new Float32Array(this._buffer.splice(0, this._targetChunk));
      this.port.postMessage(chunk, [chunk.buffer]);
    }
    return true;
  }
}
registerProcessor("pcm-capture-processor", PcmCaptureProcessor);
`;

function downsampleTo16k(input: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === 16000) return input;
  const ratio = sourceRate / 16000;
  const newLength = Math.floor(input.length / ratio);
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const next = idx + 1 < input.length ? input[idx + 1] : input[idx];
    result[i] = input[idx] * (1 - frac) + next * frac;
  }
  return result;
}

function float32ToBase64Pcm16(samples: Float32Array): string {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const samples = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return samples;
}

export interface CaptureHandle {
  sourceLabel: string;
  stop: () => void;
}

export interface StartCaptureOptions {
  stream: MediaStream;
  sourceLabel: string;
  onPcmBase64: (base64: string) => void;
  onLevel?: (level: number) => void;
  onEnded?: () => void;
  shouldTransmit: () => boolean;
}

export async function startPcmCapture(options: StartCaptureOptions): Promise<CaptureHandle> {
  const { stream, sourceLabel, onPcmBase64, onLevel, onEnded, shouldTransmit } = options;

  const audioCtx = new AudioContext({
    sampleRate: 16000,
    latencyHint: "interactive",
  });

  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }

  const audioTracks = stream.getAudioTracks();
  if (audioTracks.length === 0) {
    await audioCtx.close();
    throw new Error("No se detectó ninguna pista de audio en la fuente seleccionada.");
  }

  // Keep video track disabled so no video decoding wastes CPU/GPU
  for (const vTrack of stream.getVideoTracks()) {
    vTrack.enabled = false;
  }

  let stopped = false;
  let workletUrl: string | null = null;
  let workletNode: AudioWorkletNode | null = null;
  let scriptNode: ScriptProcessorNode | null = null;

  const source = audioCtx.createMediaStreamSource(stream);
  // Zero-gain sink keeps processing alive without causing mic feedback
  const silentGain = audioCtx.createGain();
  silentGain.gain.value = 0;
  silentGain.connect(audioCtx.destination);

  let lastLevelEmit = 0;

  const handleChunk = (raw: Float32Array) => {
    if (stopped) return;
    const pcm16k = downsampleTo16k(raw, audioCtx.sampleRate);

    if (onLevel) {
      const now = performance.now();
      if (now - lastLevelEmit > 65) {
        lastLevelEmit = now;
        let sum = 0;
        for (let i = 0; i < pcm16k.length; i += 4) {
          sum += pcm16k[i] * pcm16k[i];
        }
        const rms = Math.sqrt(sum / Math.max(1, pcm16k.length / 4));
        onLevel(Math.min(1, rms * 3.8));
      }
    }

    if (!shouldTransmit()) return;
    onPcmBase64(float32ToBase64Pcm16(pcm16k));
  };

  let usedWorklet = false;
  if ("audioWorklet" in audioCtx && typeof AudioWorkletNode !== "undefined") {
    try {
      const blob = new Blob([WORKLET_CODE], { type: "application/javascript" });
      workletUrl = URL.createObjectURL(blob);
      await audioCtx.audioWorklet.addModule(workletUrl);
      workletNode = new AudioWorkletNode(audioCtx, "pcm-capture-processor", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
      });
      workletNode.port.onmessage = (event) => {
        if (event.data instanceof Float32Array) {
          handleChunk(event.data);
        }
      };
      source.connect(workletNode);
      workletNode.connect(silentGain);
      usedWorklet = true;
    } catch {
      usedWorklet = false;
    }
  }

  if (!usedWorklet) {
    scriptNode = audioCtx.createScriptProcessor(2048, 1, 1);
    scriptNode.onaudioprocess = (event) => {
      handleChunk(new Float32Array(event.inputBuffer.getChannelData(0)));
    };
    source.connect(scriptNode);
    scriptNode.connect(silentGain);
  }

  const primaryTrack = audioTracks[0];
  const handleEnded = () => {
    if (!stopped) {
      cleanup();
      onEnded?.();
    }
  };
  primaryTrack.addEventListener("ended", handleEnded);

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    primaryTrack.removeEventListener("ended", handleEnded);
    try {
      workletNode?.port.close();
      workletNode?.disconnect();
      scriptNode?.disconnect();
      source.disconnect();
      silentGain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    if (workletUrl) {
      URL.revokeObjectURL(workletUrl);
      workletUrl = null;
    }
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore stop errors
      }
    }
    void audioCtx.close().catch(() => {});
  };

  return {
    sourceLabel,
    stop: cleanup,
  };
}

export async function requestSystemAudioStream(): Promise<{ stream: MediaStream; label: string }> {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function") {
    throw new Error(
      "Tu navegador no admite capturar audio del sistema o Discord. Usa Chrome o Edge en PC."
    );
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: {
      width: { ideal: 16, max: 64 },
      height: { ideal: 16, max: 64 },
      frameRate: { ideal: 1, max: 1 },
    },
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      // Prefer capturing system/tab audio cleanly in Chromium
      suppressLocalAudioPlayback: false,
    } as MediaTrackConstraints,
  });

  const audioTracks = stream.getAudioTracks();
  if (audioTracks.length === 0) {
    for (const t of stream.getTracks()) t.stop();
    throw new Error(
      'No se compartió el audio. Vuelve a intentarlo y marca la casilla "Compartir audio" en la ventana del navegador.'
    );
  }

  const label = audioTracks[0].label || "Audio de Discord / Sistema";
  return { stream, label };
}

export async function requestMicrophoneStream(deviceId?: string): Promise<{ stream: MediaStream; label: string }> {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    throw new Error("Tu navegador no permite acceder al micrófono.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      deviceId: deviceId ? { exact: deviceId } : undefined,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const track = stream.getAudioTracks()[0];
  return {
    stream,
    label: track?.label || "Micrófono predeterminado",
  };
}

export class PcmAudioPlayer {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private nextStartTime = 0;
  private volume = 0.75;
  private activeSources = new Set<AudioBufferSourceNode>();

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioContext({ sampleRate: 24000 });
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = this.volume;
      this.gainNode.connect(this.ctx.destination);
      this.nextStartTime = 0;
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setVolume(percent: number): void {
    this.volume = Math.max(0, Math.min(1, percent / 100));
    if (this.gainNode) {
      this.gainNode.gain.value = this.volume;
    }
  }

  enqueue(base64Pcm: string): void {
    const ctx = this.ensureContext();
    if (!this.gainNode) return;

    const floatData = base64Pcm16ToFloat32(base64Pcm);
    if (floatData.length === 0) return;

    const buffer = ctx.createBuffer(1, floatData.length, 24000);
    buffer.getChannelData(0).set(floatData);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.gainNode);

    const now = ctx.currentTime;
    if (this.nextStartTime < now + 0.02) {
      this.nextStartTime = now + 0.04;
    }

    source.start(this.nextStartTime);
    this.nextStartTime += buffer.duration;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
    };
  }

  clear(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeSources.clear();
    if (this.ctx) {
      this.nextStartTime = this.ctx.currentTime;
    }
  }

  dispose(): void {
    this.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.gainNode = null;
    }
  }
}
