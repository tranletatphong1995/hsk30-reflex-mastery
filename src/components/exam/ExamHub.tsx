import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  GraduationCap,
  Lock,
  Play,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import type { ExamAttempt, ExamResult, HskLevel, LevelDataset } from '../../types';
import {
  generateLevelExam,
  gradeExamAttempt,
  isExamLockedByRemediation,
} from '../../modules/exam';
import { useLearningStore, useTts } from '../../hooks';
import { Badge, Button, Card } from '../ui';
import { ExamRunner } from './ExamRunner';
import { ExamResultView } from './ExamResultView';

interface ExamHubProps {
  dataset: LevelDataset;
  onGoToPractice: () => void;
}

export const ExamHub: React.FC<ExamHubProps> = ({
  dataset,
  onGoToPractice,
}) => {
  const { state, dispatch } = useLearningStore();
  const { speak } = useTts(state.settings.ttsRate, state.settings.ttsVoiceName);

  const lvlProg = state.levels[dataset.level];
  const lockedByRemediation = isExamLockedByRemediation(lvlProg.activeRemediation);

  const [activeAttempt, setActiveAttempt] = useState<ExamAttempt | null>(null);
  const [latestResult, setLatestResult] = useState<ExamResult | null>(null);

  const completedSentencesCount = Object.values(lvlProg.sentenceProgress).filter(
    (s) => s.repCount >= 100
  ).length;

  const handleStartFreshExam = () => {
    const freshSeed = Date.now();
    const attempt = generateLevelExam(
      dataset.level,
      dataset.sentences,
      dataset.vocab,
      dataset.grammar,
      freshSeed
    );
    setLatestResult(null);
    setActiveAttempt(attempt);
  };

  const handleFinishAttempt = (completed: ExamAttempt) => {
    const graded = gradeExamAttempt(completed);
    dispatch({ type: 'SUBMIT_EXAM_RESULT', result: graded });
    setActiveAttempt(null);
    setLatestResult(graded);
  };

  if (activeAttempt) {
    return (
      <ExamRunner
        attempt={activeAttempt}
        sentences={dataset.sentences}
        onSpeak={(txt, rate) => speak(txt, rate)}
        onFinishAttempt={handleFinishAttempt}
        onCancel={() => setActiveAttempt(null)}
      />
    );
  }

  if (latestResult) {
    return (
      <ExamResultView
        result={latestResult}
        onUnlockAndAdvance={(nextLvl: HskLevel) => {
          dispatch({ type: 'SWITCH_LEVEL', level: nextLvl });
          setLatestResult(null);
          onGoToPractice();
        }}
        onGoToRemediation={() => {
          setLatestResult(null);
          onGoToPractice();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
          <GraduationCap className="w-6 h-6 text-[var(--cinnabar)]" />
          Bài Kiểm Tra Lên Lớp — HSK {dataset.level} (Chuẩn 3.0)
        </h2>
        <p className="text-xs sm:text-sm text-[var(--text-muted)]">
          Đề thi tự động sinh ngẫu nhiên mới hoàn toàn mỗi lần làm (20 câu • 4 kỹ năng). Đạt tổng ≥ 85% (mỗi phần ≥ 75%) để mở khóa HSK tiếp theo.
        </p>
      </div>

      {/* Remediation Lock Warning */}
      {lockedByRemediation && (
        <Card padding="md" className="border-red-500/40 bg-red-500/10 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-red-700 dark:text-red-300">
                Đề thi đang tạm khóa — Cần vá xong {lvlProg.activeRemediation.filter((i) => !i.resolved).length} lỗ hổng kiến thức!
              </div>
              <p className="text-xs text-[var(--text-ink)]">
                Lần thi trước bạn bị hổng kiến thức ở một số câu/chữ Hán. Hãy quay lại đúng vị trí đó học 30 lần không Pinyin & viết lại chữ, sau đó hệ thống sẽ tự reset đề thi mới hoàn toàn cho bạn thi lại từ đầu.
              </p>
            </div>
          </div>

          <Button variant="danger" onClick={onGoToPractice}>
            <Wrench className="w-4 h-4" />
            Quay về chỗ hỏng để học lại ngay
          </Button>
        </Card>
      )}

      {/* Exam Overview Card */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Badge tone="cinnabar">HSK {dataset.level} → HSK {Math.min(4, dataset.level + 1)}</Badge>
              {lvlProg.passedExam && (
                <Badge tone="jade">
                  <Award className="w-3.5 h-3.5" />
                  Đã đỗ lên lớp
                </Badge>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-bold mt-2">
              Cấu trúc bài thi tổng hợp 4 phần (Đề tự động reset mỗi lượt)
            </h3>
          </div>

          <div className="text-right text-xs text-[var(--text-muted)]">
            Tiến độ câu đã đọc 100x:{' '}
            <strong className="text-[var(--text-ink)]">
              {completedSentencesCount}/{dataset.sentences.length}
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-ink)]">
            <div className="font-bold">1. Phát âm không Pinyin (5 câu)</div>
            <div className="text-[var(--text-muted)] mt-0.5">
              Đọc thành tiếng câu Hán tự ngẫu nhiên, kiểm tra độ chuẩn thanh điệu bản xứ.
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-ink)]">
            <div className="font-bold">2. Phản xạ Nghĩa Việt ↔ Trung (5 câu)</div>
            <div className="text-[var(--text-muted)] mt-0.5">
              Nhìn chữ Hán hoặc nghe giọng mẫu (không Pinyin) chọn nghĩa đúng.
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-ink)]">
            <div className="font-bold">3. Ngữ pháp & Ghép câu 3.0 (5 câu)</div>
            <div className="text-[var(--text-muted)] mt-0.5">
              Sắp xếp từ xáo trộn thành câu hoàn chỉnh theo đúng ngữ pháp HSK {dataset.level}.
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-ink)]">
            <div className="font-bold">4. Chữ Hán & Bút thuận (5 câu)</div>
            <div className="text-[var(--text-muted)] mt-0.5">
              Viết tay trực tiếp đúng thứ tự nét chữ Hán HSK {dataset.level}.
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            Mỗi lần bấm thi sẽ sinh bộ đề mới 100% (tự động reset).
          </div>

          <Button
            variant="primary"
            size="lg"
            disabled={lockedByRemediation}
            onClick={handleStartFreshExam}
          >
            {lockedByRemediation ? (
              <>
                <Lock className="w-4 h-4" />
                Đang khóa — Vá lỗ hổng trước
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Bắt đầu làm bài thi mới
              </>
            )}
          </Button>
        </div>
      </Card>

      {/* Exam History */}
      {lvlProg.examHistory.length > 0 && (
        <Card padding="md" className="space-y-3">
          <h4 className="text-sm font-bold">Lịch sử thi HSK {dataset.level}</h4>
          <div className="space-y-2">
            {lvlProg.examHistory.map((h) => (
              <div
                key={h.seed}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-subtle)] text-xs"
              >
                <div>
                  <span className="font-bold">
                    {new Date(h.completedAt).toLocaleString('vi-VN')}
                  </span>
                  <span className="text-[var(--text-muted)] ml-2">
                    Mã đề #{h.seed % 10000}
                  </span>
                </div>
                <Badge tone={h.passed ? 'jade' : 'red'}>
                  {h.passed ? 'ĐỖ' : 'TRƯỢT'} • {h.overallScore}%
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
