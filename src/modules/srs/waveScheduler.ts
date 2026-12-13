import type {
  ActiveWaveGate,
  SentenceProgress,
  WaveReviewTask,
} from '../../types';
import {
  WAVE_MAX_DUE_ITEMS_PER_GATE,
  WAVE_MAX_REPS_PER_GATE,
  WAVE_SCHEDULE,
  type WaveStepConfig,
} from '../../config/appConfig';

export function getWaveStepByIndex(waveNumber: number): WaveStepConfig | null {
  return WAVE_SCHEDULE.find((w) => w.wave === waveNumber) || null;
}

/**
 * Computes adaptive repetition target for a review wave:
 * - Base reps follow the down -> up -> down wave curve (20 -> 10 -> 6 -> 15 -> 8 -> 18 -> 5 -> 10 -> 4)
 * - Boosts +35% if average native score < 75%
 * - Adds +2 reps per post-rep-30 hint lookup (capped at +10)
 */
export function calculateAdaptiveWaveReps(
  step: WaveStepConfig,
  progress: SentenceProgress
): { reps: number; reasonVi: string } {
  let reps = step.baseReps;
  const reasons: string[] = [step.labelVi];

  if (progress.scoreCount > 0 && progress.avgNativeScore < 75) {
    reps = Math.ceil(reps * 1.35);
    reasons.push(`Tăng cường +35% do điểm phát âm TB ${Math.round(progress.avgNativeScore)}% < 75%`);
  }

  if (progress.postNoPinyinLookupCount > 0) {
    const bonus = Math.min(10, progress.postNoPinyinLookupCount * 2);
    reps += bonus;
    reasons.push(`+${bonus} lần do từng tra lại từ sau lần 30`);
  }

  if (!progress.recallPassed) {
    reps = Math.max(reps, 15);
    reasons.push('Chưa pass kiểm tra thuộc lòng');
  }

  return { reps, reasonVi: reasons.join(' • ') };
}

/**
 * Computes all due wave review tasks when the learner finishes sentence `completedSentenceIndex`.
 * Applies session capping (max 3 tasks / ~36 reps) so review stays energetic and consistent
 * ("hàng chục lần đọc & kiểm tra") without blocking progress endlessly.
 */
export function buildWaveReviewGate(
  completedSentenceId: string,
  completedSentenceIndex: number,
  allProgress: Record<string, SentenceProgress>
): ActiveWaveGate | null {
  const candidates: Array<{ task: WaveReviewTask; priority: number }> = [];

  for (const prog of Object.values(allProgress)) {
    // Only review previously completed sentences strictly before the just-finished sentence
    // OR Wave 1 on sentences at lag >= 1 (including the sentence right before current)
    if (prog.sentenceIndex > completedSentenceIndex) continue;
    if (prog.repCount < 100) continue;

    const nextWaveNumber = (prog.currentWave || 0) + 1;
    const step = getWaveStepByIndex(nextWaveNumber);
    if (!step) continue;

    // Trigger when lag since completion/last review meets step lag
    const lagSinceCompletion = completedSentenceIndex - prog.sentenceIndex;
    const alreadyReviewedAtThisPoint =
      prog.lastReviewedAtSentenceIndex >= completedSentenceIndex;

    if (alreadyReviewedAtThisPoint) continue;
    if (lagSinceCompletion < step.lag) continue;

    const { reps, reasonVi } = calculateAdaptiveWaveReps(step, prog);

    // Higher priority for: earlier waves (1, 4, 6), weak score, and overdue lag
    const weaknessWeight = prog.avgNativeScore < 75 ? 40 : 0;
    const surgeWeight = step.direction === 'surge' ? 25 : 0;
    const overdueWeight = (lagSinceCompletion - step.lag) * 3;
    const recencyBonus = step.wave === 1 ? 50 : 0;
    const priority = weaknessWeight + surgeWeight + overdueWeight + recencyBonus;

    candidates.push({
      priority,
      task: {
        sentenceId: prog.sentenceId,
        sentenceIndex: prog.sentenceIndex,
        wave: step.wave,
        direction: step.direction,
        requiredReps: reps,
        completedReps: 0,
        requiresRecall: step.requiresRecall,
        requiresWriting: step.requiresWriting,
        recallCompleted: !step.requiresRecall,
        writingCompleted: !step.requiresWriting,
        labelVi: step.labelVi,
        reasonVi,
      },
    });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.priority - a.priority);

  const selected: WaveReviewTask[] = [];
  let totalReps = 0;

  for (const item of candidates) {
    if (selected.length >= WAVE_MAX_DUE_ITEMS_PER_GATE) break;
    if (selected.length > 0 && totalReps + item.task.requiredReps > WAVE_MAX_REPS_PER_GATE) {
      continue;
    }
    selected.push(item.task);
    totalReps += item.task.requiredReps;
  }

  if (selected.length === 0) return null;

  return {
    triggeredAfterSentenceId: completedSentenceId,
    triggeredAtSentenceIndex: completedSentenceIndex,
    tasks: selected,
    activeTaskIndex: 0,
  };
}

/**
 * Returns the full wave trajectory preview for display in UI.
 */
export function getWaveTrajectorySummary(): Array<{
  wave: number;
  baseReps: number;
  direction: 'initial' | 'drop' | 'surge';
  lag: number;
}> {
  return WAVE_SCHEDULE.map((w) => ({
    wave: w.wave,
    baseReps: w.baseReps,
    direction: w.direction,
    lag: w.lag,
  }));
}
