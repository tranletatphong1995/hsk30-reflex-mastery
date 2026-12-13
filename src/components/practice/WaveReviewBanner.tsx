import React from 'react';
import { ArrowDownRight, ArrowUpRight, Layers, Sparkles } from 'lucide-react';
import type { ActiveWaveGate, WaveReviewTask } from '../../types';
import { getWaveTrajectorySummary } from '../../modules/srs';
import { Badge, Card } from '../ui';

interface WaveReviewBannerProps {
  gate: ActiveWaveGate;
  activeTask: WaveReviewTask;
}

export const WaveReviewBanner: React.FC<WaveReviewBannerProps> = ({
  gate,
  activeTask,
}) => {
  const trajectory = getWaveTrajectorySummary();

  return (
    <Card
      padding="sm"
      className="bg-gradient-to-r from-amber-500/12 via-[var(--bg-surface)] to-[#C83E2B]/10 border-amber-500/35 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300">
            <Layers className="w-4 h-4" />
          </span>
          <div>
            <div className="text-xs sm:text-sm font-extrabold text-[var(--text-ink)]">
              Phiên Dò Bài Đa Sóng ({gate.activeTaskIndex + 1}/{gate.tasks.length}) — Không Pinyin
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {activeTask.reasonVi}
            </div>
          </div>
        </div>

        <Badge tone={activeTask.direction === 'surge' ? 'cinnabar' : 'amber'}>
          {activeTask.direction === 'surge' ? (
            <ArrowUpRight className="w-3.5 h-3.5" />
          ) : (
            <ArrowDownRight className="w-3.5 h-3.5" />
          )}
          Sóng {activeTask.wave}: {activeTask.completedReps}/{activeTask.requiredReps} lần
        </Badge>
      </div>

      {/* Wave Rhythm Visual */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-[10px]">
        <span className="inline-flex items-center gap-1 text-[var(--text-muted)] font-semibold mr-1 shrink-0">
          <Sparkles className="w-3 h-3 text-amber-500" />
          Nhịp Giảm→Tăng→Giảm:
        </span>
        {trajectory.map((step) => {
          const isCurrent = step.wave === activeTask.wave;
          const isDone = step.wave < activeTask.wave;
          return (
            <span
              key={step.wave}
              className={`px-1.5 py-0.5 rounded font-bold shrink-0 ${
                isCurrent
                  ? 'bg-[var(--cinnabar)] text-white'
                  : isDone
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {step.baseReps}
              {step.direction === 'surge' ? '↑' : '↓'}
            </span>
          );
        })}
      </div>
    </Card>
  );
};
