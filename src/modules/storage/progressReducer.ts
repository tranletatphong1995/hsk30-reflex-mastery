import type {
  ExamResult,
  GeminiQuotaState,
  HskLevel,
  SentenceProgress,
  UserProgressState,
  UserSettings,
} from '../../types';
import { LEARNING_RULES } from '../../config/appConfig';
import {
  markGeminiDailyExhausted,
  markGeminiRpmCooldown,
  reconcileGeminiQuota,
  recordGeminiUsage,
} from '../speech/geminiQuotaManager';
import { buildWaveReviewGate } from '../srs';
import {
  createRemediationQueue,
  markRemediationWritingPassed,
  recordRemediationRep,
} from '../exam';
import { createInitialProgressState, getTodayIsoDate } from './progressRepository';

export type ProgressAction =
  | { type: 'SWITCH_LEVEL'; level: HskLevel }
  | { type: 'JUMP_TO_SENTENCE'; level: HskLevel; sentenceIndex: number }
  | {
      type: 'RECORD_SENTENCE_REP';
      level: HskLevel;
      sentenceId: string;
      sentenceIndex: number;
      nativeScore: number;
    }
  | {
      type: 'LOG_WORD_LOOKUP';
      level: HskLevel;
      sentenceId: string;
      sentenceIndex: number;
    }
  | {
      type: 'COMPLETE_RECALL_TEST';
      level: HskLevel;
      sentenceId: string;
      passed: boolean;
    }
  | {
      type: 'ADVANCE_FROM_SENTENCE';
      level: HskLevel;
      sentenceId: string;
      sentenceIndex: number;
      totalSentencesInLevel: number;
    }
  | {
      type: 'RECORD_WAVE_REP';
      level: HskLevel;
      sentenceId: string;
      nativeScore: number;
    }
  | {
      type: 'COMPLETE_WAVE_RECALL';
      level: HskLevel;
      sentenceId: string;
      passed: boolean;
    }
  | {
      type: 'COMPLETE_WAVE_WRITING';
      level: HskLevel;
      sentenceId: string;
    }
  | {
      type: 'ADVANCE_WAVE_TASK';
      level: HskLevel;
      totalSentencesInLevel: number;
    }
  | {
      type: 'SUBMIT_EXAM_RESULT';
      result: ExamResult;
    }
  | {
      type: 'RECORD_REMEDIATION_REP';
      level: HskLevel;
      sentenceId: string;
      nativeScore: number;
    }
  | {
      type: 'COMPLETE_REMEDIATION_WRITING';
      level: HskLevel;
      sentenceId: string;
    }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<UserSettings> }
  | { type: 'RECONCILE_GEMINI_QUOTA'; nowMs?: number }
  | { type: 'RECORD_GEMINI_USAGE'; audioSeconds: number; nowMs?: number }
  | { type: 'MARK_GEMINI_DAILY_EXHAUSTED'; nowMs?: number }
  | { type: 'MARK_GEMINI_RPM_COOLDOWN'; retryAfterSec?: number; nowMs?: number }
  | { type: 'UPDATE_GEMINI_CONFIG'; patch: Partial<GeminiQuotaState> }
  | { type: 'IMPORT_STATE'; state: UserProgressState }
  | { type: 'RESET_ALL' };

function ensureSentenceProgress(
  existing: SentenceProgress | undefined,
  level: HskLevel,
  sentenceId: string,
  sentenceIndex: number
): SentenceProgress {
  return (
    existing || {
      sentenceId,
      level,
      sentenceIndex,
      repCount: 0,
      bestNativeScore: 0,
      avgNativeScore: 0,
      scoreCount: 0,
      postNoPinyinLookupCount: 0,
      recallPassed: false,
      recallAttempts: 0,
      writingDoneChars: [],
      currentWave: 0,
      waveRepsCompleted: 0,
      lastReviewedAtSentenceIndex: sentenceIndex,
    }
  );
}

function updateStreak(state: UserProgressState): { streakDays: number; lastStudyDate: string } {
  const today = getTodayIsoDate();
  if (state.lastStudyDate === today) {
    return { streakDays: state.streakDays, lastStudyDate: today };
  }
  const prev = new Date(state.lastStudyDate);
  const curr = new Date(today);
  const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
  return {
    streakDays: diffDays === 1 ? state.streakDays + 1 : 1,
    lastStudyDate: today,
  };
}

export function progressReducer(
  state: UserProgressState,
  action: ProgressAction
): UserProgressState {
  switch (action.type) {
    case 'SWITCH_LEVEL': {
      if (!state.levels[action.level]?.unlocked) return state;
      return { ...state, activeLevel: action.level };
    }

    case 'JUMP_TO_SENTENCE': {
      const lvl = state.levels[action.level];
      if (!lvl?.unlocked) return state;
      return {
        ...state,
        activeLevel: action.level,
        levels: {
          ...state.levels,
          [action.level]: {
            ...lvl,
            currentSentenceIndex: Math.max(0, action.sentenceIndex),
          },
        },
      };
    }

    case 'RECORD_SENTENCE_REP': {
      const lvl = state.levels[action.level];
      const sp = ensureSentenceProgress(
        lvl.sentenceProgress[action.sentenceId],
        action.level,
        action.sentenceId,
        action.sentenceIndex
      );

      const nextRep = Math.min(LEARNING_RULES.TARGET_REPS, sp.repCount + 1);
      const nextCount = sp.scoreCount + 1;
      const nextAvg = Math.round((sp.avgNativeScore * sp.scoreCount + action.nativeScore) / nextCount);
      const now = Date.now();
      const streak = updateStreak(state);

      const updatedSp: SentenceProgress = {
        ...sp,
        repCount: nextRep,
        bestNativeScore: Math.max(sp.bestNativeScore, action.nativeScore),
        avgNativeScore: nextAvg,
        scoreCount: nextCount,
        lastPracticedAt: now,
        completedAt:
          nextRep >= LEARNING_RULES.TARGET_REPS && !sp.completedAt ? now : sp.completedAt,
      };

      return {
        ...state,
        totalRepsAllTime: state.totalRepsAllTime + 1,
        ...streak,
        levels: {
          ...state.levels,
          [action.level]: {
            ...lvl,
            sentenceProgress: {
              ...lvl.sentenceProgress,
              [action.sentenceId]: updatedSp,
            },
          },
        },
      };
    }

    case 'LOG_WORD_LOOKUP': {
      const lvl = state.levels[action.level];
      const sp = ensureSentenceProgress(
        lvl.sentenceProgress[action.sentenceId],
        action.level,
        action.sentenceId,
        action.sentenceIndex
      );

      if (sp.repCount + 1 < LEARNING_RULES.PINYIN_HIDE_AT_REP) {
        return state;
      }

      return {
        ...state,
        levels: {
          ...state.levels,
          [action.level]: {
            ...lvl,
            sentenceProgress: {
              ...lvl.sentenceProgress,
              [action.sentenceId]: {
                ...sp,
                postNoPinyinLookupCount: sp.postNoPinyinLookupCount + 1,
              },
            },
          },
        },
      };
    }

    case 'COMPLETE_RECALL_TEST': {
      const lvl = state.levels[action.level];
      const sp = lvl.sentenceProgress[action.sentenceId];
      if (!sp) return state;

      return {
        ...state,
        levels: {
          ...state.levels,
          [action.level]: {
            ...lvl,
            sentenceProgress: {
              ...lvl.sentenceProgress,
              [action.sentenceId]: {
                ...sp,
                recallPassed: sp.recallPassed || action.passed,
                recallAttempts: sp.recallAttempts + 1,
              },
            },
          },
        },
      };
    }

    case 'ADVANCE_FROM_SENTENCE': {
      const lvl = state.levels[action.level];
      const sp = lvl.sentenceProgress[action.sentenceId];
      if (!sp || sp.repCount < LEARNING_RULES.TARGET_REPS) return state;

      const gate = buildWaveReviewGate(
        action.sentenceId,
        action.sentenceIndex,
        lvl.sentenceProgress
      );

      if (gate) {
        return {
          ...state,
          levels: {
            ...state.levels,
            [action.level]: {
              ...lvl,
              activeWaveGate: gate,
            },
          },
        };
      }

      const nextIdx = Math.min(action.totalSentencesInLevel - 1, action.sentenceIndex + 1);
      return {
        ...state,
        levels: {
          ...state.levels,
          [action.level]: {
            ...lvl,
            currentSentenceIndex: nextIdx,
          },
        },
      };
    }

    case 'RECORD_WAVE_REP': {
      const lvl = state.levels[action.level];
      const gate = lvl.activeWaveGate;
      if (!gate) return state;

      const activeTask = gate.tasks[gate.activeTaskIndex];
      if (!activeTask || activeTask.sentenceId !== action.sentenceId) return state;

      const updatedTasks = gate.tasks.map((t, idx) =>
        idx === gate.activeTaskIndex
          ? { ...t, completedReps: Math.min(t.requiredReps, t.completedReps + 1) }
          : t
      );

      const sp = lvl.sentenceProgress[action.sentenceId];
      const updatedSp = sp
        ? {
            ...sp,
            waveRepsCompleted: sp.waveRepsCompleted + 1,
            bestNativeScore: Math.max(sp.bestNativeScore, action.nativeScore),
            avgNativeScore: Math.round(
              (sp.avgNativeScore * sp.scoreCount + action.nativeScore) / (sp.scoreCount + 1)
            ),
            scoreCount: sp.scoreCount + 1,
            lastPracticedAt: Date.now(),
          }
        : undefined;

      const streak = updateStreak(state);

      return {
        ...state,
        totalRepsAllTime: state.totalRepsAllTime + 1,
        ...streak,
        levels: {
          ...state.levels,
          [action.level]: {
            ...lvl,
            activeWaveGate: { ...gate, tasks: updatedTasks },
            sentenceProgress: updatedSp
              ? { ...lvl.sentenceProgress, [action.sentenceId]: updatedSp }
              : lvl.sentenceProgress,
          },
        },
      };
    }

    case 'COMPLETE_WAVE_RECALL': {
      const lvl = state.levels[action.level];
      const gate = lvl.activeWaveGate;
      if (!gate) return state;

      const updatedTasks = gate.tasks.map((t, idx) => {
        if (idx !== gate.activeTaskIndex || t.sentenceId !== action.sentenceId) return t;
        // If recall failed, add +5 penalty reps and reset wave depth on sentence progress
        return action.passed
          ? { ...t, recallCompleted: true }
          : { ...t, requiredReps: t.requiredReps + 5, recallCompleted: false };
      });

      const sp = lvl.sentenceProgress[action.sentenceId];
      const updatedSp = sp
        ? {
            ...sp,
            recallPassed: action.passed,
            recallAttempts: sp.recallAttempts + 1,
            currentWave: action.passed ? sp.currentWave : 0,
          }
        : undefined;

      return {
        ...state,
        levels: {
          ...state.levels,
          [action.level]: {
            ...lvl,
            activeWaveGate: { ...gate, tasks: updatedTasks },
            sentenceProgress: updatedSp
              ? { ...lvl.sentenceProgress, [action.sentenceId]: updatedSp }
              : lvl.sentenceProgress,
          },
        },
      };
    }

    case 'COMPLETE_WAVE_WRITING': {
      const lvl = state.levels[action.level];
      const gate = lvl.activeWaveGate;
      if (!gate) return state;

      const updatedTasks = gate.tasks.map((t, idx) =>
        idx === gate.activeTaskIndex && t.sentenceId === action.sentenceId
          ? { ...t, writingCompleted: true }
          : t
      );

      return {
        ...state,
        levels: {
          ...state.levels,
          [action.level]: {
            ...lvl,
            activeWaveGate: { ...gate, tasks: updatedTasks },
          },
        },
      };
    }

    case 'ADVANCE_WAVE_TASK': {
      const lvl = state.levels[action.level];
      const gate = lvl.activeWaveGate;
      if (!gate) return state;

      const currentTask = gate.tasks[gate.activeTaskIndex];
      if (!currentTask) return state;
      const done =
        currentTask.completedReps >= currentTask.requiredReps &&
        currentTask.recallCompleted &&
        currentTask.writingCompleted;
      if (!done) return state;

      const sp = lvl.sentenceProgress[currentTask.sentenceId];
      const updatedSentenceProgress = sp
        ? {
            ...lvl.sentenceProgress,
            [currentTask.sentenceId]: {
              ...sp,
              currentWave: currentTask.wave,
              lastReviewedAtSentenceIndex: gate.triggeredAtSentenceIndex,
            },
          }
        : lvl.sentenceProgress;

      if (gate.activeTaskIndex + 1 < gate.tasks.length) {
        return {
          ...state,
          levels: {
            ...state.levels,
            [action.level]: {
              ...lvl,
              activeWaveGate: {
                ...gate,
                activeTaskIndex: gate.activeTaskIndex + 1,
              },
              sentenceProgress: updatedSentenceProgress,
            },
          },
        };
      }

      // All wave review tasks completed -> clear gate and advance to next new sentence
      const nextIdx = Math.min(
        action.totalSentencesInLevel - 1,
        gate.triggeredAtSentenceIndex + 1
      );
      return {
        ...state,
        levels: {
          ...state.levels,
          [action.level]: {
            ...lvl,
            activeWaveGate: null,
            currentSentenceIndex: nextIdx,
            sentenceProgress: updatedSentenceProgress,
          },
        },
      };
    }

    case 'SUBMIT_EXAM_RESULT': {
      const { result } = action;
      const lvl = state.levels[result.level];
      const nextLevel = (result.level + 1) as HskLevel;

      const updatedLevels = {
        ...state.levels,
        [result.level]: {
          ...lvl,
          passedExam: lvl.passedExam || result.passed,
          examHistory: [result, ...lvl.examHistory].slice(0, 15),
          activeRemediation: result.passed ? [] : createRemediationQueue(result.weakSpots),
          lastExamSeed: result.seed,
        },
      };

      if (result.passed && nextLevel <= 4 && updatedLevels[nextLevel]) {
        updatedLevels[nextLevel] = {
          ...updatedLevels[nextLevel],
          unlocked: true,
        };
      }

      return {
        ...state,
        levels: updatedLevels,
      };
    }

    case 'RECORD_REMEDIATION_REP': {
      const lvl = state.levels[action.level];
      const updatedQueue = recordRemediationRep(
        lvl.activeRemediation,
        action.sentenceId,
        action.nativeScore
      );
      const anyLeft = updatedQueue.some((i) => !i.resolved);
      const streak = updateStreak(state);

      return {
        ...state,
        totalRepsAllTime: state.totalRepsAllTime + 1,
        ...streak,
        levels: {
          ...state.levels,
          [action.level]: {
            ...lvl,
            activeRemediation: anyLeft ? updatedQueue : [],
            lastExamSeed: anyLeft ? lvl.lastExamSeed : Date.now(),
          },
        },
      };
    }

    case 'COMPLETE_REMEDIATION_WRITING': {
      const lvl = state.levels[action.level];
      const updatedQueue = markRemediationWritingPassed(
        lvl.activeRemediation,
        action.sentenceId
      );
      const anyLeft = updatedQueue.some((i) => !i.resolved);

      return {
        ...state,
        levels: {
          ...state.levels,
          [action.level]: {
            ...lvl,
            activeRemediation: anyLeft ? updatedQueue : [],
            lastExamSeed: anyLeft ? lvl.lastExamSeed : Date.now(),
          },
        },
      };
    }

    case 'UPDATE_SETTINGS': {
      return {
        ...state,
        settings: {
          ...state.settings,
          ...action.patch,
        },
      };
    }

    case 'RECONCILE_GEMINI_QUOTA': {
      const nextQuota = reconcileGeminiQuota(state.geminiQuota, action.nowMs);
      if (nextQuota === state.geminiQuota) return state;
      return {
        ...state,
        geminiQuota: nextQuota,
      };
    }

    case 'RECORD_GEMINI_USAGE': {
      return {
        ...state,
        geminiQuota: recordGeminiUsage(state.geminiQuota, action.audioSeconds, action.nowMs),
      };
    }

    case 'MARK_GEMINI_DAILY_EXHAUSTED': {
      return {
        ...state,
        geminiQuota: markGeminiDailyExhausted(state.geminiQuota, action.nowMs),
      };
    }

    case 'MARK_GEMINI_RPM_COOLDOWN': {
      return {
        ...state,
        geminiQuota: markGeminiRpmCooldown(
          state.geminiQuota,
          action.retryAfterSec ?? 60,
          action.nowMs
        ),
      };
    }

    case 'UPDATE_GEMINI_CONFIG': {
      const merged: GeminiQuotaState = {
        ...state.geminiQuota,
        ...action.patch,
      };
      if (typeof action.patch.dailyRequestLimit === 'number') {
        merged.dailyExhausted = merged.usedRequestsToday >= Math.max(1, merged.dailyRequestLimit);
      }
      return {
        ...state,
        geminiQuota: reconcileGeminiQuota(merged),
      };
    }

    case 'IMPORT_STATE': {
      return action.state;
    }

    case 'RESET_ALL': {
      return createInitialProgressState();
    }

    default:
      return state;
  }
}
