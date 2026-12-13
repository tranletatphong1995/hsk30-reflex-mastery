import type { HskLevel } from './curriculum';

export type ExamSectionType =
  | 'pronunciation_no_pinyin'
  | 'meaning_reflex'
  | 'grammar_reorder'
  | 'hanzi_writing';

export interface ExamQuestion {
  id: string;
  section: ExamSectionType;
  sectionTitleVi: string;
  promptVi: string;
  targetChinese?: string;
  sourceSentenceId: string;
  sourceGrammarId?: string;
  sourceVocabIds: string[];
  /** For multiple choice */
  options?: string[];
  correctOptionIndex?: number;
  /** For word reorder */
  shuffledTokens?: string[];
  correctTokensOrder?: string[];
  /** For hanzi writing */
  targetChar?: string;
  targetWordMeaningVi?: string;
  targetWordPinyin?: string;
}

export interface ExamAnswerRecord {
  questionId: string;
  isCorrect: boolean;
  score: number; // 0..100
  userAnswerSummary: string;
}

export interface WeakSpotDiagnosis {
  id: string;
  section: ExamSectionType;
  sentenceId: string;
  grammarId?: string;
  vocabId?: string;
  targetChar?: string;
  reasonVi: string;
  requiredRemediationReps: number;
  requiresWritingQuiz: boolean;
}

export interface RemediationItem extends WeakSpotDiagnosis {
  completedReps: number;
  avgScore: number;
  scoreCount: number;
  writingPassed: boolean;
  resolved: boolean;
}

export interface ExamAttempt {
  seed: number;
  level: HskLevel;
  startedAt: number;
  questions: ExamQuestion[];
  answers: Record<string, ExamAnswerRecord>;
}

export interface ExamResult {
  seed: number;
  level: HskLevel;
  completedAt: number;
  overallScore: number;
  passed: boolean;
  sectionScores: Record<ExamSectionType, number>;
  weakSpots: WeakSpotDiagnosis[];
}
