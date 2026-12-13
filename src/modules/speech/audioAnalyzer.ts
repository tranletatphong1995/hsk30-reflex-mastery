import type { AcousticMetrics, PitchFrameSample } from '../../types';
import { detectYinPitchHz } from './pitchToneAnalyzer';

/**
 * Web Audio API analyzer for real-time amplitude bars,
 * speaking duration, and live YIN F0 pitch contour frames.
 */
export class AudioMeter {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private startedAt = 0;
  private samples: number[] = [];
  private pitchSamples: number[] = [];
  private pitchFrames: PitchFrameSample[] = [];

  async start(onVolume: (bars: number[]) => void): Promise<boolean> {
    this.stop();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.startedAt = performance.now();
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const WinAudio = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!WinAudio) {
        this.startedAt = performance.now();
        return true;
      }

      this.context = new WinAudio();
      const source = this.context.createMediaStreamSource(this.stream);
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 2048;
      source.connect(this.analyser);

      const freqData = new Uint8Array(this.analyser.frequencyBinCount);
      const timeData = new Float32Array(this.analyser.fftSize);
      this.startedAt = performance.now();
      this.samples = [];
      this.pitchSamples = [];
      this.pitchFrames = [];

      const tick = () => {
        if (!this.analyser || !this.context) return;
        this.analyser.getByteFrequencyData(freqData);
        this.analyser.getFloatTimeDomainData(timeData);

        let sum = 0;
        for (let i = 0; i < freqData.length; i++) sum += freqData[i];
        const avg = sum / freqData.length / 255;
        this.samples.push(avg);

        const { f0Hz, rms } = detectYinPitchHz(timeData, this.context.sampleRate);
        this.pitchFrames.push({
          timeMs: Math.round(performance.now() - this.startedAt),
          f0Hz,
          rms,
        });

        if (f0Hz !== null) {
          this.pitchSamples.push(f0Hz);
        }

        const bars: number[] = [];
        const step = Math.max(1, Math.floor(freqData.length / 12));
        for (let i = 0; i < 12; i++) {
          const v = freqData[i * step] / 255;
          bars.push(Math.max(0.12, Math.min(1, v * 1.8)));
        }
        onVolume(bars);
        this.rafId = requestAnimationFrame(tick);
      };

      this.rafId = requestAnimationFrame(tick);
      return true;
    } catch {
      this.startedAt = performance.now();
      return false;
    }
  }

  stop(): AcousticMetrics {
    const durationMs = this.startedAt > 0 ? Math.round(performance.now() - this.startedAt) : 0;
    const avgVol =
      this.samples.length > 0
        ? this.samples.reduce((a, b) => a + b, 0) / this.samples.length
        : 0;
    const peakVol = this.samples.length > 0 ? Math.max(...this.samples) : 0;
    const voicedCount = this.samples.filter((v) => v > 0.04).length;
    const voicedRatio = this.samples.length > 0 ? voicedCount / this.samples.length : 0;
    const pitchVariance = computeStdDev(this.pitchSamples);

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.context) {
      this.context.close().catch(() => {});
      this.context = null;
    }
    this.analyser = null;
    this.startedAt = 0;

    const capturedFrames = this.pitchFrames;
    this.pitchFrames = [];

    return {
      durationMs,
      averageVolume: Number(avgVol.toFixed(3)),
      peakVolume: Number(peakVol.toFixed(3)),
      voicedRatio: Number(voicedRatio.toFixed(3)),
      pitchVariance: Number(pitchVariance.toFixed(2)),
      pitchFrames: capturedFrames,
    };
  }
}

function computeStdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}
