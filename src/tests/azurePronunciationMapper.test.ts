import { describe, expect, it } from 'vitest';
import {
  mapAzureToPronunciationResult,
  type AzureSpeechResponse,
} from '../modules/speech/azurePronunciationMapper';
import type { SentenceToken } from '../types';

const tokens: SentenceToken[] = [
  { text: '你好', pinyin: 'nǐhǎo', toneNumbers: [3, 3], meaningVi: 'xin chào', isPunctuation: false, isTargetWord: true },
  { text: '。', pinyin: '', toneNumbers: [], meaningVi: '', isPunctuation: true, isTargetWord: false },
];

describe('azurePronunciationMapper', () => {
  it('scores clean native-level Azure SAPI output as correct', () => {
    const resp: AzureSpeechResponse = {
      RecognitionStatus: 'Success',
      DisplayText: '你好',
      NBest: [
        {
          Confidence: 0.96,
          Display: '你好',
          PronunciationAssessment: {
            PronScore: 93,
            AccuracyScore: 95,
            FluencyScore: 92,
            CompletenessScore: 100,
          },
          Words: [
            {
              Word: '你好',
              PronunciationAssessment: { AccuracyScore: 95, ErrorType: 'None' },
              Phonemes: [
                { Phoneme: 'n', PronunciationAssessment: { AccuracyScore: 96 } },
                { Phoneme: 'i3', PronunciationAssessment: { AccuracyScore: 94 } },
                { Phoneme: 'h', PronunciationAssessment: { AccuracyScore: 97 } },
                { Phoneme: 'ao3', PronunciationAssessment: { AccuracyScore: 93 } },
              ],
            },
          ],
        },
      ],
    };

    const res = mapAzureToPronunciationResult(resp, tokens);
    expect(res.engineUsed).toBe('azure');
    expect(res.nativeScore).toBeGreaterThanOrEqual(92);
    expect(res.wrongWords).toHaveLength(0);
  });

  it('strictly flags tone-bearing SAPI phoneme weakness as tone_error', () => {
    const resp: AzureSpeechResponse = {
      RecognitionStatus: 'Success',
      DisplayText: '你好',
      NBest: [
        {
          Confidence: 0.88,
          Display: '你好',
          PronunciationAssessment: {
            PronScore: 72,
            AccuracyScore: 74,
            FluencyScore: 80,
            CompletenessScore: 100,
          },
          Words: [
            {
              Word: '你好',
              PronunciationAssessment: { AccuracyScore: 74, ErrorType: 'None' },
              Phonemes: [
                { Phoneme: 'n', PronunciationAssessment: { AccuracyScore: 91 } },
                { Phoneme: 'i3', PronunciationAssessment: { AccuracyScore: 88 } },
                { Phoneme: 'h', PronunciationAssessment: { AccuracyScore: 90 } },
                { Phoneme: 'ao3', PronunciationAssessment: { AccuracyScore: 52 } },
              ],
            },
          ],
        },
      ],
    };

    const res = mapAzureToPronunciationResult(resp, tokens);
    expect(res.wrongWords).toHaveLength(1);
    expect(res.wrongWords[0].status).toBe('tone_error');
    expect(res.wrongWords[0].tipVi).toContain('ao3');
    expect(res.wrongWords[0].phonemes?.length).toBe(4);
  });
});
