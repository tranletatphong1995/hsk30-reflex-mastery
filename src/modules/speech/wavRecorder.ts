export interface RecordedWavResult {
  wavBuffer: ArrayBuffer;
  durationSeconds: number;
  pcmSamples: Float32Array;
  sampleRate: number;
}

const TARGET_SAMPLE_RATE = 16000;
const SILENCE_THRESHOLD = 0.035;
const TRAILING_SILENCE_MS = 950;
const MAX_RECORD_MS = 12000;

/**
 * Resamples mono Float32 PCM from `srcRate` down/up to 16kHz 16-bit PCM WAV.
 */
export function encodeMonoWav16k(samples: Float32Array, srcSampleRate: number): ArrayBuffer {
  const ratio = srcSampleRate / TARGET_SAMPLE_RATE;
  const outLength = Math.max(1, Math.floor(samples.length / ratio));
  const buffer = new ArrayBuffer(44 + outLength * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + outLength * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, outLength * 2, true);

  let offset = 44;
  for (let i = 0; i < outLength; i++) {
    const srcIdx = i * ratio;
    const idx0 = Math.floor(srcIdx);
    const idx1 = Math.min(samples.length - 1, idx0 + 1);
    const frac = srcIdx - idx0;
    const interp = samples[idx0] * (1 - frac) + samples[idx1] * frac;
    const clamped = Math.max(-1, Math.min(1, interp));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

/**
 * Records audio with live waveform + Voice Activity Detection auto-stop,
 * then converts to cross-browser 16kHz mono PCM WAV for Azure Speech.
 */
export class WavSpeechRecorder {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private maxTimerId: number | null = null;
  private chunks: Blob[] = [];
  private isAborted = false;

  async start(callbacks: {
    onStart?: () => void;
    onVolume: (bars: number[]) => void;
    onComplete: (res: RecordedWavResult) => void;
    onError: (msgVi: string) => void;
  }): Promise<boolean> {
    this.abort();
    this.isAborted = false;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      callbacks.onError('Trình duyệt không hỗ trợ ghi âm MediaRecorder.');
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });

      const WinAudio =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      this.audioCtx = new WinAudio();
      const source = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);

      const mimeOptions = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', ''];
      const chosenMime = mimeOptions.find((m) => !m || MediaRecorder.isTypeSupported(m)) || '';
      this.recorder = chosenMime
        ? new MediaRecorder(this.stream, { mimeType: chosenMime })
        : new MediaRecorder(this.stream);

      this.chunks = [];
      const startedAt = performance.now();
      let speechDetected = false;
      let lastSpeechAt = startedAt;

      this.recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
      };

      this.recorder.onstop = async () => {
        const durationSeconds = Math.max(1, (performance.now() - startedAt) / 1000);
        const blob = new Blob(this.chunks, { type: this.recorder?.mimeType || 'audio/webm' });
        const decodeCtx = this.audioCtx;
        this.cleanupTracksOnly();

        if (this.isAborted) {
          decodeCtx?.close().catch(() => {});
          return;
        }

        if (!speechDetected || blob.size < 400) {
          decodeCtx?.close().catch(() => {});
          callbacks.onError('Chưa nghe thấy giọng nói rõ. Hãy nói sát micro hơn.');
          return;
        }

        try {
          const rawBuf = await blob.arrayBuffer();
          const ctx = decodeCtx || new WinAudio();
          const decoded = await ctx.decodeAudioData(rawBuf);
          const channel0 = decoded.getChannelData(0);
          const pcmSamples = new Float32Array(channel0);
          const sampleRate = decoded.sampleRate;
          const wavBuffer = encodeMonoWav16k(pcmSamples, sampleRate);
          ctx.close().catch(() => {});
          callbacks.onComplete({ wavBuffer, durationSeconds, pcmSamples, sampleRate });
        } catch {
          decodeCtx?.close().catch(() => {});
          callbacks.onError('Không thể giải mã đoạn ghi âm trên thiết bị này.');
        }
      };

      const freqData = new Uint8Array(this.analyser.frequencyBinCount);
      const tick = () => {
        if (!this.analyser || !this.recorder || this.recorder.state !== 'recording') return;
        this.analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < freqData.length; i++) sum += freqData[i];
        const avg = sum / freqData.length / 255;

        const now = performance.now();
        if (avg >= SILENCE_THRESHOLD) {
          speechDetected = true;
          lastSpeechAt = now;
        } else if (speechDetected && now - lastSpeechAt >= TRAILING_SILENCE_MS) {
          this.stop();
          return;
        }

        const bars: number[] = [];
        const step = Math.max(1, Math.floor(freqData.length / 12));
        for (let i = 0; i < 12; i++) {
          bars.push(Math.max(0.12, Math.min(1, (freqData[i * step] / 255) * 1.8)));
        }
        callbacks.onVolume(bars);
        this.rafId = requestAnimationFrame(tick);
      };

      this.recorder.start(150);
      callbacks.onStart?.();
      this.rafId = requestAnimationFrame(tick);

      this.maxTimerId = window.setTimeout(() => {
        if (this.recorder && this.recorder.state === 'recording') {
          this.stop();
        }
      }, MAX_RECORD_MS);

      return true;
    } catch {
      this.abort();
      callbacks.onError('Không thể truy cập micro. Hãy cấp quyền Micro cho trình duyệt.');
      return false;
    }
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.maxTimerId !== null) {
      window.clearTimeout(this.maxTimerId);
      this.maxTimerId = null;
    }
    if (this.recorder && this.recorder.state === 'recording') {
      try {
        this.recorder.stop();
      } catch {
        this.cleanupTracksOnly();
      }
    }
  }

  abort(): void {
    this.isAborted = true;
    this.stop();
    this.cleanupTracksOnly();
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private cleanupTracksOnly(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.maxTimerId !== null) {
      window.clearTimeout(this.maxTimerId);
      this.maxTimerId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.analyser = null;
  }
}
