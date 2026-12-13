import type { HskLevel } from './curriculum';
import type { ExamResult, RemediationItem } from './exam';
import type { EnginePreference, GeminiModelId } from './speech';

export interface GeminiQuotaState {
  enginePreference: EnginePreference;
  customKey: string;
  model: GeminiModelId;
  dailyRequestLimit: number;
  usedRequestsToday: number;
  usedSecondsToday: number;
  cycleStartAt: number;
  nextResetAt: number; // Next midnight America/Los_Angeles (PT)
  dailyExhausted: boolean;
  rpmCooldownUntil: number;
}

export type ScaffoldingPhase = 1 | 2 | 3 | 4;

export interface ScaffoldingState {
  phase: ScaffoldingPhase;
  currentRep: number; // 1..100
  completedReps: number; // 0..100
  showPinyin: boolean;
  pinyinOpacity: number;
  showFullMeaning: boolean;
  showLiteralHint: boolean;
  showGrammarHighlight: boolean;
  meaningPromptRequired: boolean;
  phaseLabelVi: string;
  phaseInstructionVi: string;
}

export interface SentenceProgress {
  sentenceId: string;
  level: HskLevel;
  sentenceIndex: number;
  repCount: number;
  bestNativeScore: number;
  avgNativeScore: number;
  scoreCount: number;
  postNoPinyinLookupCount: number;
  recallPassed: boolean;
  recallAttempts: number;
  writingDoneChars: string[];
  currentWave: number;
  waveRepsCompleted: number;
  lastReviewedAtSentenceIndex: number;
  completedAt?: number;
  lastPracticedAt?: number;
}

export interface WaveReviewTask {
  sentenceId: string;
  sentenceIndex: number;
  wave: number;
  direction: 'initial' | 'drop' | 'surge';
  requiredReps: number;
  completedReps: number;
  requiresRecall: boolean;
  requiresWriting: boolean;
  recallCompleted: boolean;
  writingCompleted: boolean;
  labelVi: string;
  reasonVi: string;
}

export interface ActiveWaveGate {
  triggeredAfterSentenceId: string;
  triggeredAtSentenceIndex: number;
  tasks: WaveReviewTask[];
  activeTaskIndex: number;
}

export interface UserSettings {
  ttsRate: number;
  ttsVoiceName: string;
  autoLoopMic: boolean;
  darkMode: boolean;
  soundEffects: boolean;
}

export interface LevelProgress {
  level: HskLevel;
  unlocked: boolean;
  passedExam: boolean;
  currentSentenceIndex: number;
  sentenceProgress: Record<string, SentenceProgress>;
  activeWaveGate: ActiveWaveGate | null;
  activeRemediation: RemediationItem[];
  examHistory: ExamResult[];
  lastExamSeed?: number;
}

export interface UserProgressState {
  version: number;
  activeLevel: HskLevel;
  totalRepsAllTime: number;
  streakDays: number;
  lastStudyDate: string;
  settings: UserSettings;
  geminiQuota: GeminiQuotaState;
  levels: Record<HskLevel, LevelProgress>;
}
