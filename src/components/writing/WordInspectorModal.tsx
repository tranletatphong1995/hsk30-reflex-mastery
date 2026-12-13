import React, { useEffect, useState } from 'react';
import { Eye, Sparkles, Volume2 } from 'lucide-react';
import type { SentenceToken, VocabItem } from '../../types';
import { Badge, Button, ModalSheet } from '../ui';
import { HanziStrokeCanvas } from './HanziStrokeCanvas';

interface WordInspectorModalProps {
  open: boolean;
  onClose: () => void;
  token: SentenceToken | null;
  vocabItem?: VocabItem;
  isNoPinyinStage: boolean;
  onSpeakWord: (text: string, rate?: number) => void;
  onLogPostNoPinyinLookup?: () => void;
}

export const WordInspectorModal: React.FC<WordInspectorModalProps> = ({
  open,
  onClose,
  token,
  vocabItem,
  isNoPinyinStage,
  onSpeakWord,
  onLogPostNoPinyinLookup,
}) => {
  const [revealedPinyin, setRevealedPinyin] = useState(false);

  useEffect(() => {
    setRevealedPinyin(false);
  }, [token?.text, open]);

  if (!token) return null;

  const hanzi = vocabItem?.hanzi || token.text;
  const pinyinText = vocabItem?.pinyin || token.pinyin;
  const meaningVi = vocabItem?.meaningVi || token.meaningVi || 'Xem nghĩa trong câu';
  const showPinyinDirectly = !isNoPinyinStage || revealedPinyin;

  const handleRevealPinyin = () => {
    if (!revealedPinyin) {
      setRevealedPinyin(true);
      onLogPostNoPinyinLookup?.();
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={`Tra từ & Tập viết: ${hanzi}`}
      subtitle={
        vocabItem
          ? `HSK ${vocabItem.level} (Chuẩn 3.0) • ${vocabItem.posVi}`
          : 'Từ trong câu đang luyện'
      }
      maxWidthClass="sm:max-w-lg"
    >
      <div className="space-y-5">
        {/* Header Summary */}
        <div className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-ink)]">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="font-hanzi text-3xl sm:text-4xl font-bold text-[var(--text-ink)]">
                {hanzi}
              </span>
              {vocabItem?.traditional && vocabItem.traditional !== hanzi && (
                <span className="font-hanzi text-sm text-[var(--text-muted)]">
                  (Phồn: {vocabItem.traditional})
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {showPinyinDirectly ? (
                <span className="text-base font-bold text-[var(--cinnabar)]">
                  {pinyinText}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleRevealPinyin}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer hover:bg-amber-500/25"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Đang ẩn Pinyin (chạm để xem gợi ý)
                </button>
              )}

              {vocabItem?.hanViet && (
                <Badge tone="neutral">Hán-Việt: {vocabItem.hanViet}</Badge>
              )}
            </div>

            <p className="text-sm sm:text-base font-semibold text-[var(--text-ink)] pt-1">
              Nghĩa: <span className="text-[var(--jade)]">{meaningVi}</span>
            </p>
          </div>

          <div className="flex flex-col gap-1.5 shrink-0">
            <Button variant="primary" size="sm" onClick={() => onSpeakWord(hanzi, 0.9)}>
              <Volume2 className="w-3.5 h-3.5" />
              Nghe
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onSpeakWord(hanzi, 0.65)}>
              Chậm 0.65x
            </Button>
          </div>
        </div>

        {/* Memory Tip */}
        {vocabItem?.memoryTip && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs sm:text-sm">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-800 dark:text-amber-300">Mẹo nhớ: </span>
              <span className="text-[var(--text-ink)]">{vocabItem.memoryTip}</span>
            </div>
          </div>
        )}

        {/* Interactive Stroke Writing Canvas */}
        <div className="pt-1 border-t border-[var(--border-ink)]">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3 text-center">
            Hướng dẫn cách viết & Tập viết theo thứ tự nét
          </div>
          <HanziStrokeCanvas word={hanzi} size={200} initialMode="view" />
        </div>
      </div>
    </ModalSheet>
  );
};
