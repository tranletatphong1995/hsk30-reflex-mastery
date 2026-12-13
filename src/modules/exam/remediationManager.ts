import type { RemediationItem, WeakSpotDiagnosis } from '../../types';
import { LEARNING_RULES } from '../../config/appConfig';

export function createRemediationQueue(weakSpots: WeakSpotDiagnosis[]): RemediationItem[] {
  return weakSpots.map((ws) => ({
    ...ws,
    completedReps: 0,
    avgScore: 0,
    scoreCount: 0,
    writingPassed: !ws.requiresWritingQuiz,
    resolved: false,
  }));
}

export function recordRemediationRep(
  queue: RemediationItem[],
  sentenceId: string,
  nativeScore: number
): RemediationItem[] {
  return queue.map((item) => {
    if (item.sentenceId !== sentenceId || item.resolved) return item;
    const nextCount = item.scoreCount + 1;
    const nextAvg = Math.round((item.avgScore * item.scoreCount + nativeScore) / nextCount);
    const nextReps = item.completedReps + 1;
    const repsDone = nextReps >= item.requiredRemediationReps;
    const scoreOk = nextAvg >= LEARNING_RULES.REMEDIATION_MIN_SCORE || nextReps >= item.requiredRemediationReps + 10;
    const resolved = repsDone && scoreOk && item.writingPassed;

    return {
      ...item,
      completedReps: nextReps,
      avgScore: nextAvg,
      scoreCount: nextCount,
      resolved,
    };
  });
}

export function markRemediationWritingPassed(
  queue: RemediationItem[],
  sentenceId: string
): RemediationItem[] {
  return queue.map((item) => {
    if (item.sentenceId !== sentenceId) return item;
    const repsDone = item.completedReps >= item.requiredRemediationReps;
    const scoreOk =
      item.avgScore >= LEARNING_RULES.REMEDIATION_MIN_SCORE ||
      item.completedReps >= item.requiredRemediationReps + 10;
    return {
      ...item,
      writingPassed: true,
      resolved: repsDone && scoreOk,
    };
  });
}

export function isExamLockedByRemediation(queue: RemediationItem[]): boolean {
  return queue.some((item) => !item.resolved);
}

export function getNextUnresolvedRemediation(queue: RemediationItem[]): RemediationItem | null {
  return queue.find((item) => !item.resolved) || null;
}
