import { describe, expect, it } from 'vitest';
import { mapGeminiToPronunciationResult } from '../modules/speech/geminiPronunciationMapper';
import type { SentenceToken } from '../types';

const tokens: SentenceToken[] = [
  { text: '你好', pinyin: 'nǐhǎo', toneNumbers: [3, 3], meaningVi: 'xin chào', isPunctuation: false, isTargetWord: true },
  { text: '。', pinyin: '', toneNumbers: [], meaningVi: '', isPunctuation: true, isTargetWord: false },
];

describe('geminiPronunciationMapper', () => {
  it('maps clean Gemini audio evaluation as correct with high nativeScore', () => {
    const res = mapGeminiToPronunciationResult(
      {
        heardTranscript: '你好',
        nativeScore: 94,
        syllableScore: 95,
        toneScore: 93,
        fluencyScore: 94,
        summaryVi: 'Phát âm chuẩn xác, biến điệu 3+3 tự nhiên.',
        charEvaluations: [
          { char: '你', expectedPinyin: 'ní', heardPinyin: 'ní', status: 'correct', score: 95, tipVi: '' },
          { char: '好', expectedPinyin: 'hǎo', heardPinyin: 'hǎo', status: 'correct', score: 93, tipVi: '' },
        ],
      },
      '你好。',
      tokens
    );

    expect(res.engineUsed).toBe('gemini');
    expect(res.nativeScore).toBe(94);
    expect(res.wrongWords).toHaveLength(0);
  });

  it('strictly flags tone error and aligns diagnostics onto tokens', () => {
    const res = mapGeminiToPronunciationResult(
      {
        heardTranscript: '你好',
        nativeScore: 68,
        syllableScore: 86,
        toneScore: 55,
        fluencyScore: 78,
        summaryVi: 'Chữ 好 đọc ngang giống thanh 1 thay vì thanh 3.',
        charEvaluations: [
          { char: '你', expectedPinyin: 'ní', heardPinyin: 'ní', status: 'correct', score: 90, tipVi: '' },
          {
            char: '好',
            expectedPinyin: 'hǎo',
            heardPinyin: 'hāo',
            status: 'tone_error',
            score: 52,
            tipVi: 'Cần hạ giọng sâu xuống thanh 3 ở "好".',
          },
        ],
      },
      '你好。',
      tokens
    );

    expect(res.wrongWords).toHaveLength(1);
    expect(res.wrongWords[0].token.text).toBe('你好');
    expect(res.wrongWords[0].status).toBe('tone_error');
    expect(res.wrongWords[0].tipVi).toContain('hạ giọng');
    expect(res.wrongWords[0].phonemes?.length).toBe(2);
  });
});
