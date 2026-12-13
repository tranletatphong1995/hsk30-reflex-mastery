import React from 'react';
import { AlertCircle, Award, ArrowRight, Wrench } from 'lucide-react';
import type { ExamResult, HskLevel } from '../../types';
import { BRAND } from '../../config/appConfig';
import { Badge, Button, Card } from '../ui';

interface ExamResultViewProps {
  result: ExamResult;
  onUnlockAndAdvance: (nextLevel: HskLevel) => void;
  onGoToRemediation: () => void;
}

const SECTION_LABELS: Record<string, string> = {
  pronunciation_no_pinyin: 'Phát âm không Pinyin',
  meaning_reflex: 'Phản xạ Nghĩa',
  grammar_reorder: 'Ngữ pháp & Ghép câu',
  hanzi_writing: 'Chữ Hán & Bút thuận',
};

export const ExamResultView: React.FC<ExamResultViewProps> = ({
  result,
  onUnlockAndAdvance,
  onGoToRemediation,
}) => {
  const nextLevel = (result.level + 1) as HskLevel;

  return (
    <Card padding="lg" className="space-y-5">
      <div className="text-center space-y-2">
        {result.passed ? (
          <>
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-emerald-500/15 text-[var(--jade)] mx-auto">
              <Award className="w-9 h-9" />
            </div>
            <h3 className="text-2xl font-extrabold text-[var(--jade)]">
              CHÚC MỪNG! ĐỖ LÊN LỚP HSK {result.level} ({result.overallScore}%)
            </h3>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Chứng nhận hoàn thành chuẩn HSK 3.0 Cấp {result.level} • {BRAND.author}
            </p>
          </>
        ) : (
          <>
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-red-500/15 text-red-600 mx-auto">
              <AlertCircle className="w-9 h-9" />
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-red-600 dark:text-red-400">
              CHƯA ĐẠT ({result.overallScore}% — Cần ≥ 85% & mỗi phần ≥ 75%)
            </h3>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Phát hiện {result.weakSpots.length} điểm hỏng kiến thức. Hệ thống đã khóa bài thi tạm thời và đưa bạn quay lại đúng chỗ hỏng để luyện lại cho chắc!
            </p>
          </>
        )}
      </div>

      {/* 4 Section Scores */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {Object.entries(result.sectionScores).map(([key, score]) => (
          <div
            key={key}
            className="p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-ink)] text-center"
          >
            <div className="text-[11px] text-[var(--text-muted)] font-medium">
              {SECTION_LABELS[key] || key}
            </div>
            <div
              className={`text-xl font-extrabold mt-1 ${
                score >= 75 ? 'text-[var(--jade)]' : 'text-red-600 dark:text-red-400'
              }`}
            >
              {score}%
            </div>
          </div>
        ))}
      </div>

      {/* Weak spots list if failed */}
      {!result.passed && result.weakSpots.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Danh sách lỗ hổng cần quay lại sửa ngay:
          </div>
          <div className="space-y-2">
            {result.weakSpots.map((ws) => (
              <div
                key={ws.id}
                className="p-3 rounded-xl bg-red-500/8 border border-red-500/20 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-bold text-red-700 dark:text-red-300">
                    [{SECTION_LABELS[ws.section]}]
                  </span>{' '}
                  <span>{ws.reasonVi}</span>
                </div>
                <Badge tone="red">30 lần không Pinyin</Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex justify-center pt-2">
        {result.passed ? (
          result.level < 4 ? (
            <Button
              variant="jade"
              size="lg"
              onClick={() => onUnlockAndAdvance(nextLevel)}
            >
              Mở khóa & Bắt đầu học HSK {nextLevel}
              <ArrowRight className="w-4 h-4" />
            </Button>
          ) : (
            <Badge tone="jade">
              Bạn đã chinh phục trọn vẹn HSK 1 → HSK 4 chuẩn 3.0!
            </Badge>
          )
        ) : (
          <Button variant="danger" size="lg" onClick={onGoToRemediation}>
            <Wrench className="w-4 h-4" />
            Quay về đúng chỗ hỏng học lại ngay
          </Button>
        )}
      </div>
    </Card>
  );
};
