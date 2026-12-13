import React from 'react';
import { Award, CheckCircle2, Lock, Play, Sparkles } from 'lucide-react';
import type { HskLevel, LevelDataset } from '../../types';
import { HSK_LEVEL_INFO } from '../../config/appConfig';
import { LEVEL_META } from '../../data/levelMeta';
import { useLearningStore } from '../../hooks';
import { Badge, Button, Card } from '../ui';

interface RoadmapViewProps {
  activeDataset: LevelDataset | null;
  onJumpToPractice: () => void;
  onOpenExam: () => void;
}

export const RoadmapView: React.FC<RoadmapViewProps> = ({
  activeDataset,
  onJumpToPractice,
  onOpenExam,
}) => {
  const { state, dispatch } = useLearningStore();
  const activeLvl = state.activeLevel;
  const activeLvlProg = state.levels[activeLvl];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--text-ink)]">
          Lộ trình HSK 3.0 (Cấp 1 → Cấp 4)
        </h2>
        <p className="text-xs sm:text-sm text-[var(--text-muted)]">
          Đọc 100 lần/câu • Ẩn Pinyin từ lần 30 • Dò bài đa sóng (Giảm → Tăng → Giảm) • Đỗ ≥ 85% để mở khóa cấp tiếp theo.
        </p>
      </div>

      {/* 4 HSK Levels Ladder */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {([1, 2, 3, 4] as HskLevel[]).map((lvl) => {
          const info = HSK_LEVEL_INFO[lvl];
          const meta = LEVEL_META[lvl];
          const prog = state.levels[lvl];
          const completedSentences = Object.values(prog.sentenceProgress).filter(
            (sp) => sp.repCount >= 100
          ).length;
          const totalSentences = meta?.sentenceCount || 1;
          const pct = Math.round((completedSentences / totalSentences) * 100);
          const isCurrent = state.activeLevel === lvl;

          return (
            <Card
              key={lvl}
              padding="md"
              className={`space-y-3 transition-all ${
                isCurrent ? 'border-[var(--cinnabar)] ring-2 ring-[#C83E2B]/15' : ''
              } ${!prog.unlocked ? 'opacity-70' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="px-2 py-0.5 rounded-lg text-xs font-extrabold text-white"
                      style={{ backgroundColor: info.badgeColor }}
                    >
                      HSK {lvl} ({info.cefr})
                    </span>
                    {prog.passedExam && (
                      <Badge tone="jade">
                        <Award className="w-3 h-3" />
                        Đã đỗ lên lớp
                      </Badge>
                    )}
                    {!prog.unlocked && (
                      <Badge tone="neutral">
                        <Lock className="w-3 h-3" />
                        Đang khóa
                      </Badge>
                    )}
                  </div>
                  <h3 className="text-base font-bold mt-2">{info.title}</h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    {info.descriptionVi}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs bg-[var(--bg-subtle)] p-2.5 rounded-xl">
                <div>
                  <div className="text-[var(--text-muted)] text-[11px]">Từ vựng 3.0</div>
                  <div className="font-extrabold">
                    {info.newWords} từ
                    <span className="block text-[10px] font-medium text-[var(--text-muted)]">
                      (Tích lũy {info.cumulativeWords})
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)] text-[11px]">Số câu luyện</div>
                  <div className="font-extrabold">{totalSentences} câu</div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)] text-[11px]">Ngữ pháp</div>
                  <div className="font-extrabold">{meta?.grammarCount || 0} điểm</div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>Tiến độ 100-lần/câu</span>
                  <span>
                    {completedSentences}/{totalSentences} ({pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--cinnabar)] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                {prog.unlocked ? (
                  <>
                    <Button
                      variant={isCurrent ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => {
                        dispatch({ type: 'SWITCH_LEVEL', level: lvl });
                        onJumpToPractice();
                      }}
                    >
                      <Play className="w-3.5 h-3.5" />
                      {isCurrent ? 'Đang học cấp này' : `Chuyển sang HSK ${lvl}`}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        dispatch({ type: 'SWITCH_LEVEL', level: lvl });
                        onOpenExam();
                      }}
                    >
                      Thi lên lớp
                    </Button>
                  </>
                ) : (
                  <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Thi đỗ HSK {lvl - 1} (≥ 85%) để mở khóa
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Active Level Units & Sentence Navigator */}
      {activeDataset && (
        <Card padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--cinnabar)]" />
                Danh sách bài học HSK {activeLvl} ({activeDataset.sentences.length} câu)
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Bấm vào bất kỳ câu đã hoàn thành hoặc câu hiện tại để luyện lại ngay.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {(LEVEL_META[activeLvl]?.units || []).map((unit) => {
              const unitSentences = activeDataset.sentences.filter(
                (s) => s.unit === unit.unit
              );
              const doneInUnit = unitSentences.filter(
                (s) => (activeLvlProg.sentenceProgress[s.id]?.repCount || 0) >= 100
              ).length;

              return (
                <div
                  key={unit.unit}
                  className="p-3 rounded-xl bg-[var(--bg-subtle)]/60 border border-[var(--border-ink)] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-bold">
                      Bài {unit.unit}: {unit.unitTitle}
                    </div>
                    <Badge tone={doneInUnit === unitSentences.length ? 'jade' : 'neutral'}>
                      {doneInUnit}/{unitSentences.length} câu xong
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {unitSentences.map((s) => {
                      const sp = activeLvlProg.sentenceProgress[s.id];
                      const reps = sp?.repCount || 0;
                      const isDone = reps >= 100;
                      const isCurrent = s.index === activeLvlProg.currentSentenceIndex;
                      const isReachable =
                        isDone || isCurrent || s.index <= activeLvlProg.currentSentenceIndex;

                      return (
                        <button
                          key={s.id}
                          type="button"
                          disabled={!isReachable}
                          onClick={() => {
                            dispatch({
                              type: 'JUMP_TO_SENTENCE',
                              level: activeLvl,
                              sentenceIndex: s.index,
                            });
                            onJumpToPractice();
                          }}
                          title={`${s.chinese} — ${s.vietnamese} (${reps}/100 lần)`}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 ${
                            isCurrent
                              ? 'bg-[var(--cinnabar)] text-white border-[var(--cinnabar)]'
                              : isDone
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-ink)]'
                          }`}
                        >
                          {isDone && <CheckCircle2 className="w-3 h-3" />}
                          <span>#{s.index + 1}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
};
