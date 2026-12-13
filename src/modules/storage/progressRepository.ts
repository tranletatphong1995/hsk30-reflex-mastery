import type { HskLevel, LevelProgress, UserProgressState } from '../../types';
import { STORAGE_KEY } from '../../config/appConfig';
import {
  createInitialGeminiQuotaState,
  reconcileGeminiQuota,
} from '../speech/geminiQuotaManager';

function createInitialLevelProgress(level: HskLevel, unlocked: boolean): LevelProgress {
  return {
    level,
    unlocked,
    passedExam: false,
    currentSentenceIndex: 0,
    sentenceProgress: {},
    activeWaveGate: null,
    activeRemediation: [],
    examHistory: [],
  };
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createInitialProgressState(): UserProgressState {
  return {
    version: 1,
    activeLevel: 1,
    totalRepsAllTime: 0,
    streakDays: 1,
    lastStudyDate: getTodayIsoDate(),
    settings: {
      ttsRate: 1.0,
      ttsVoiceName: '',
      autoLoopMic: false,
      darkMode: false,
      soundEffects: true,
    },
    geminiQuota: createInitialGeminiQuotaState(),
    levels: {
      1: createInitialLevelProgress(1, true),
      2: createInitialLevelProgress(2, false),
      3: createInitialLevelProgress(3, false),
      4: createInitialLevelProgress(4, false),
    },
  };
}

export function loadProgressState(): UserProgressState {
  const fallback = createInitialProgressState();
  if (typeof window === 'undefined' || !window.localStorage) return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<UserProgressState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.levels) return fallback;

    return {
      ...fallback,
      ...parsed,
      settings: {
        ...fallback.settings,
        ...(parsed.settings || {}),
      },
      geminiQuota: reconcileGeminiQuota({
        ...fallback.geminiQuota,
        ...(parsed.geminiQuota || {}),
      }),
      levels: {
        1: { ...fallback.levels[1], ...(parsed.levels[1] || {}), unlocked: true },
        2: { ...fallback.levels[2], ...(parsed.levels[2] || {}) },
        3: { ...fallback.levels[3], ...(parsed.levels[3] || {}) },
        4: { ...fallback.levels[4], ...(parsed.levels[4] || {}) },
      },
    };
  } catch {
    return fallback;
  }
}

export function saveProgressState(state: UserProgressState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota / private mode storage errors gracefully
  }
}

export function exportProgressToken(state: UserProgressState): string {
  const json = JSON.stringify(state);
  return btoa(unescape(encodeURIComponent(json)));
}

export function importProgressToken(token: string): UserProgressState | null {
  try {
    const trimmed = token.trim();
    const json = trimmed.startsWith('{')
      ? trimmed
      : decodeURIComponent(escape(atob(trimmed)));
    const parsed = JSON.parse(json) as Partial<UserProgressState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.levels || !parsed.levels[1]) {
      return null;
    }
    const base = createInitialProgressState();
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      geminiQuota: reconcileGeminiQuota({
        ...base.geminiQuota,
        ...(parsed.geminiQuota || {}),
      }),
      levels: {
        1: { ...base.levels[1], ...(parsed.levels[1] || {}), unlocked: true },
        2: { ...base.levels[2], ...(parsed.levels[2] || {}) },
        3: { ...base.levels[3], ...(parsed.levels[3] || {}) },
        4: { ...base.levels[4], ...(parsed.levels[4] || {}) },
      },
    };
  } catch {
    return null;
  }
}
