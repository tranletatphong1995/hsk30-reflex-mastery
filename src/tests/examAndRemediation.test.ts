import { describe, expect, it } from 'vitest';
import { generateLevelExam } from '../modules/exam/examGenerator';
import { gradeExamAttempt } from '../modules/exam/examGrader';
import {
  isExamLockedByRemediation,
  markRemediationWritingPassed,
  recordRemediationRep,
} from '../modules/exam/remediationManager';
import { progressReducer } from '../modules/storage/progressReducer';
import { createInitialProgressState } from '../modules/storage/progressRepository';
import type { GrammarPoint, RemediationItem, SentenceItem, VocabItem } from '../types';

const mockVocab: VocabItem[] = Array.from({ length: 20 }, (_, i) => ({
  vocabId: `hsk1-${String(i + 1).padStart(4, '0')}`,
  id: i + 1,
  level: 1,
  hanzi: ['你好', '谢谢', '学生', '老师', '喝茶', '苹果', '朋友', '北京', '中国', '工作'][i % 10],
  traditional: '你好',
  pinyin: 'nǐ hǎo',
  pos: '动',
  posVi: 'Động từ',
  meaningVi: `nghĩa ${i + 1}`,
  hanViet: '',
  englishDefs: [],
  memoryTip: '',
}));

const mockGrammar: GrammarPoint[] = [
  {
    id: 'hsk1-g01',
    level: 1,
    title: '是',
    pattern: 'S + 是 + N',
    explanationVi: 'Là',
    commonMistakeVi: 'Không dùng với tính từ',
  },
];

const mockSentences: SentenceItem[] = Array.from({ length: 25 }, (_, i) => ({
  id: `hsk1-s${String(i + 1).padStart(4, '0')}`,
  index: i,
  level: 1,
  unit: 1,
  unitTitle: 'Bài 1',
  chinese: `我是学生${i + 1}。`,
  pinyin: 'wǒ shì xuésheng',
  vietnamese: `Tôi là học sinh ${i + 1}.`,
  literalHint: '',
  grammarId: 'hsk1-g01',
  grammarNote: '',
  targetVocabIds: [mockVocab[i % mockVocab.length].vocabId],
  tokens: [
    { text: '我', pinyin: 'wǒ', toneNumbers: [3], meaningVi: 'tôi', isPunctuation: false, isTargetWord: true },
    { text: '是', pinyin: 'shì', toneNumbers: [4], meaningVi: 'là', isPunctuation: false, isTargetWord: true },
    { text: '学生', pinyin: 'xuésheng', toneNumbers: [2, 5], meaningVi: 'học sinh', isPunctuation: false, isTargetWord: true },
    { text: '。', pinyin: '', toneNumbers: [], meaningVi: '', isPunctuation: true, isTargetWord: false },
  ],
}));

describe('Exam auto-reset, promotion unlock & remediation loop', () => {
  it('generates different randomized questions for different seeds (auto-reset)', () => {
    const e1 = generateLevelExam(1, mockSentences, mockVocab, mockGrammar, 1001);
    const e2 = generateLevelExam(1, mockSentences, mockVocab, mockGrammar, 9999);
    expect(e1.questions.length).toBeGreaterThanOrEqual(16);
    expect(e1.questions.map((q) => q.sourceSentenceId)).not.toEqual(
      e2.questions.map((q) => q.sourceSentenceId)
    );
  });

  it('unlocks HSK 2 when exam passes >= 85% and all sections >= 75%', () => {
    const attempt = generateLevelExam(1, mockSentences, mockVocab, mockGrammar, 1234);
    for (const q of attempt.questions) {
      attempt.answers[q.id] = {
        questionId: q.id,
        isCorrect: true,
        score: 95,
        userAnswerSummary: 'ok',
      };
    }
    const result = gradeExamAttempt(attempt);
    expect(result.passed).toBe(true);
    expect(result.overallScore).toBe(95);

    const state0 = createInitialProgressState();
    const state1 = progressReducer(state0, { type: 'SUBMIT_EXAM_RESULT', result });
    expect(state1.levels[1].passedExam).toBe(true);
    expect(state1.levels[2].unlocked).toBe(true);
  });

  it('locks exam and forces remediation on weak spots when failing, then unlocks reset exam once repaired', () => {
    const attempt = generateLevelExam(1, mockSentences, mockVocab, mockGrammar, 5555);
    attempt.questions.forEach((q, idx) => {
      const fail = idx === 0 || q.section === 'hanzi_writing' && idx === attempt.questions.length - 1;
      attempt.answers[q.id] = {
        questionId: q.id,
        isCorrect: !fail,
        score: fail ? 30 : 95,
        userAnswerSummary: fail ? 'bad' : 'ok',
      };
    });

    const result = gradeExamAttempt(attempt);
    expect(result.passed).toBe(false);
    expect(result.weakSpots.length).toBeGreaterThanOrEqual(1);

    let state = progressReducer(createInitialProgressState(), {
      type: 'SUBMIT_EXAM_RESULT',
      result,
    });
    expect(state.levels[2].unlocked).toBe(false);
    expect(isExamLockedByRemediation(state.levels[1].activeRemediation)).toBe(true);

    // Repair every weak spot
    for (const item of state.levels[1].activeRemediation) {
      for (let r = 0; r < 30; r++) {
        state = progressReducer(state, {
          type: 'RECORD_REMEDIATION_REP',
          level: 1,
          sentenceId: item.sentenceId,
          nativeScore: 88,
        });
      }
      if (item.requiresWritingQuiz) {
        state = progressReducer(state, {
          type: 'COMPLETE_REMEDIATION_WRITING',
          level: 1,
          sentenceId: item.sentenceId,
        });
      }
    }

    expect(isExamLockedByRemediation(state.levels[1].activeRemediation)).toBe(false);
    expect(state.levels[1].lastExamSeed).toBeDefined();
  });

  it('direct remediation helpers track 30 reps + writing pass accurately', () => {
    let queue: RemediationItem[] = [
      {
        id: 'rem-1',
        section: 'hanzi_writing',
        sentenceId: 'hsk1-s0001',
        reasonVi: 'test',
        requiredRemediationReps: 30,
        requiresWritingQuiz: true,
        completedReps: 0,
        avgScore: 0,
        scoreCount: 0,
        writingPassed: false,
        resolved: false,
      },
    ];
    for (let i = 0; i < 30; i++) {
      queue = recordRemediationRep(queue, 'hsk1-s0001', 85);
    }
    expect(queue[0].resolved).toBe(false); // writing still needed
    queue = markRemediationWritingPassed(queue, 'hsk1-s0001');
    expect(queue[0].resolved).toBe(true);
  });
});
