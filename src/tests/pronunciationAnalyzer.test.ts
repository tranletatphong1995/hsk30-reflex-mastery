import { describe, expect, it } from 'vitest';
import { evaluatePronunciation } from '../modules/speech/pronunciationAnalyzer';
import type { SentenceToken } from '../types';

const sampleTokens: SentenceToken[] = [
  { text: '我', pinyin: 'wǒ', toneNumbers: [3], meaningVi: 'tôi', isPunctuation: false, isTargetWord: true },
  { text: '喜欢', pinyin: 'xǐhuan', toneNumbers: [3, 5], meaningVi: 'thích', isPunctuation: false, isTargetWord: true },
  { text: '喝', pinyin: 'hē', toneNumbers: [1], meaningVi: 'uống', isPunctuation: false, isTargetWord: true },
  { text: '茶', pinyin: 'chá', toneNumbers: [2], meaningVi: 'trà', isPunctuation: false, isTargetWord: true },
  { text: '。', pinyin: '', toneNumbers: [], meaningVi: '', isPunctuation: true, isTargetWord: false },
];

describe('pronunciationAnalyzer', () => {
  it('gives high native similarity (>=90%) for exact spoken transcript', () => {
    const res = evaluatePronunciation(
      '我喜欢喝茶。',
      sampleTokens,
      [{ transcript: '我喜欢喝茶', confidence: 0.95 }],
      { durationMs: 1400, averageVolume: 0.3, peakVolume: 0.7, voicedRatio: 0.7, pitchVariance: 18 }
    );
    expect(res.nativeScore).toBeGreaterThanOrEqual(90);
    expect(res.wrongWords).toHaveLength(0);
    expect(res.isPassable).toBe(true);
  });

  it('detects tone error on homophone with wrong tone (茶 chá -> 叉 chā)', () => {
    const res = evaluatePronunciation(
      '我喜欢喝茶。',
      sampleTokens,
      [{ transcript: '我喜欢喝叉', confidence: 0.85 }]
    );
    expect(res.wrongWords.length).toBe(1);
    expect(res.wrongWords[0].token.text).toBe('茶');
    expect(res.wrongWords[0].status).toBe('tone_error');
    expect(res.wrongWords[0].tipVi).toContain('Sai thanh điệu');
  });

  it('detects missing words when speaker stops halfway', () => {
    const res = evaluatePronunciation(
      '我喜欢喝茶。',
      sampleTokens,
      [{ transcript: '我喜欢', confidence: 0.85 }]
    );
    expect(res.wrongWords.length).toBeGreaterThanOrEqual(2);
    expect(res.wrongWords.some((w) => w.status === 'missing')).toBe(true);
  });
});
