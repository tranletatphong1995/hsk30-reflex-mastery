import { describe, expect, it } from 'vitest';
import {
  analyzePitchFromFrames,
  analyzePitchFromPcm,
  detectYinPitchHz,
} from '../modules/speech/pitchToneAnalyzer';
import { evaluatePronunciation } from '../modules/speech/pronunciationAnalyzer';
import type { PitchFrameSample, SentenceToken } from '../types';

function synthSweep(
  segments: Array<{ startHz: number; endHz: number; durationSec: number }>,
  sampleRate = 16000
): Float32Array {
  const totalSamples = segments.reduce(
    (sum, s) => sum + Math.round(s.durationSec * sampleRate),
    0
  );
  const out = new Float32Array(totalSamples);
  let phase = 0;
  let offset = 0;

  for (const seg of segments) {
    const count = Math.round(seg.durationSec * sampleRate);
    for (let i = 0; i < count; i++) {
      const t = count <= 1 ? 0 : i / (count - 1);
      const freq = seg.startHz + (seg.endHz - seg.startHz) * t;
      phase += (2 * Math.PI * freq) / sampleRate;
      out[offset++] = 0.4 * Math.sin(phase);
    }
  }
  return out;
}

describe('pitchToneAnalyzer (YIN F0 DSP & 4-Tone contour grading)', () => {
  it('accurately detects pure 200Hz and 320Hz fundamental frequencies with YIN', () => {
    const sr = 16000;
    const f200 = synthSweep([{ startHz: 200, endHz: 200, durationSec: 0.06 }], sr).subarray(0, 800);
    const r200 = detectYinPitchHz(f200, sr);
    expect(r200.f0Hz).not.toBeNull();
    expect(Math.abs(r200.f0Hz! - 200)).toBeLessThan(5);

    const f320 = synthSweep([{ startHz: 320, endHz: 320, durationSec: 0.06 }], sr).subarray(0, 800);
    const r320 = detectYinPitchHz(f320, sr);
    expect(r320.f0Hz).not.toBeNull();
    expect(Math.abs(r320.f0Hz! - 320)).toBeLessThan(6);
  });

  it('scores realistic 4-tone Mandarin sequence (妈麻马骂) highly', () => {
    // 妈(T1 high flat 265Hz), 麻(T2 rising 160->265Hz), 马(T3 low dip 170->110->165Hz), 骂(T4 falling 275->115Hz)
    const pcm = synthSweep([
      { startHz: 265, endHz: 265, durationSec: 0.32 },
      { startHz: 160, endHz: 265, durationSec: 0.32 },
      { startHz: 170, endHz: 110, durationSec: 0.18 },
      { startHz: 110, endHz: 165, durationSec: 0.14 },
      { startHz: 275, endHz: 115, durationSec: 0.32 },
    ]);

    const analysis = analyzePitchFromPcm(pcm, 16000, '妈麻马骂');
    expect(analysis).not.toBeNull();
    expect(analysis!.syllables).toHaveLength(4);
    expect(analysis!.overallPitchScore).toBeGreaterThanOrEqual(80);
    expect(analysis!.syllables[0].expectedTone).toBe(1);
    expect(analysis!.syllables[1].expectedTone).toBe(2);
    expect(analysis!.syllables[2].expectedTone).toBe(3);
    expect(analysis!.syllables[3].expectedTone).toBe(4);
  });

  it('strictly penalizes flat monotone speech on Tone 4 and emits Vietnamese feedback', () => {
    const frames: PitchFrameSample[] = Array.from({ length: 16 }, (_, i) => ({
      timeMs: i * 30,
      f0Hz: 165, // flat monotone
      rms: 0.2,
    }));

    const analysis = analyzePitchFromFrames(frames, '骂');
    expect(analysis).not.toBeNull();
    expect(analysis!.syllables[0].contourScore).toBeLessThan(65);
    expect(analysis!.syllables[0].feedbackVi).toContain('Thanh 4');
  });

  it('attaches pitchContour to evaluatePronunciation and flags flat acoustic tone errors', () => {
    const tokens: SentenceToken[] = [
      { text: '骂', pinyin: 'mà', toneNumbers: [4], meaningVi: 'mắng', isPunctuation: false, isTargetWord: true },
    ];
    const frames: PitchFrameSample[] = Array.from({ length: 16 }, (_, i) => ({
      timeMs: i * 30,
      f0Hz: 165, // flat voice even though STT recognized '骂'
      rms: 0.25,
    }));

    const res = evaluatePronunciation(
      '骂',
      tokens,
      [{ transcript: '骂', confidence: 0.9 }],
      {
        durationMs: 480,
        averageVolume: 0.25,
        peakVolume: 0.4,
        voicedRatio: 0.9,
        pitchVariance: 0,
        pitchFrames: frames,
      }
    );

    expect(res.pitchContour).toBeDefined();
    expect(res.wrongWords.length).toBe(1);
    expect(res.wrongWords[0].status).toBe('tone_error');
  });
});
