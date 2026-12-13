import { describe, expect, it } from 'vitest';
import {
  buildWaveReviewGate,
  getWaveTrajectorySummary,
} from '../modules/srs/waveScheduler';
import type { SentenceProgress } from '../types';

function makeProgress(idx: number, overrides: Partial<SentenceProgress> = {}): SentenceProgress {
  return {
    sentenceId: `hsk1-s${String(idx + 1).padStart(4, '0')}`,
    level: 1,
    sentenceIndex: idx,
    repCount: 100,
    bestNativeScore: 90,
    avgNativeScore: 86,
    scoreCount: 100,
    postNoPinyinLookupCount: 0,
    recallPassed: true,
    recallAttempts: 1,
    writingDoneChars: [],
    currentWave: 0,
    waveRepsCompleted: 0,
    lastReviewedAtSentenceIndex: idx,
    ...overrides,
  };
}

describe('waveScheduler down-up-down reflex consolidation', () => {
  it('follows the Giảm -> Tăng -> Giảm wave oscillation schedule', () => {
    const traj = getWaveTrajectorySummary();
    expect(traj.map((t) => t.baseReps)).toEqual([20, 10, 6, 15, 8, 18, 5, 10, 4]);
    expect(traj[1].direction).toBe('drop');
    expect(traj[2].direction).toBe('drop');
    expect(traj[3].direction).toBe('surge'); // surge up at wave 4
    expect(traj[4].direction).toBe('drop');
    expect(traj[5].direction).toBe('surge'); // surge up at wave 6
  });

  it('triggers Wave 1 (20 reps + recall) after completing the next sentence (lag >= 1)', () => {
    const all: Record<string, SentenceProgress> = {
      'hsk1-s0001': makeProgress(0, { currentWave: 0 }),
      'hsk1-s0002': makeProgress(1, { currentWave: 0 }),
    };

    const gate = buildWaveReviewGate('hsk1-s0002', 1, all);
    expect(gate).not.toBeNull();
    expect(gate!.tasks[0].sentenceId).toBe('hsk1-s0001');
    expect(gate!.tasks[0].wave).toBe(1);
    expect(gate!.tasks[0].requiredReps).toBe(20);
    expect(gate!.tasks[0].requiresRecall).toBe(true);
  });

  it('boosts reps (+35% + hint penalty) when native score < 75% and lookups > 0', () => {
    const all: Record<string, SentenceProgress> = {
      'hsk1-s0001': makeProgress(0, {
        currentWave: 0,
        avgNativeScore: 68,
        postNoPinyinLookupCount: 2,
      }),
      'hsk1-s0002': makeProgress(1, { currentWave: 0 }),
    };
    const gate = buildWaveReviewGate('hsk1-s0002', 1, all);
    // 20 * 1.35 = 27 + (2 * 2 = 4) = 31 reps
    expect(gate!.tasks[0].requiredReps).toBe(31);
  });
});
