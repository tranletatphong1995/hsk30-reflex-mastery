import React from 'react';
import type {
  PhonemeStatus,
  SentenceToken,
  WordPronunciationFeedback,
} from '../../types';

interface InteractiveSentenceProps {
  tokens: SentenceToken[];
  showPinyin: boolean;
  pinyinOpacity?: number;
  hideHanzi?: boolean;
  wordFeedback?: WordPronunciationFeedback[];
  onSelectToken: (token: SentenceToken) => void;
}

const TONE_TEXT_COLOR: Record<number, string> = {
  1: 'text-[var(--tone-1)]',
  2: 'text-[var(--tone-2)]',
  3: 'text-[var(--tone-3)]',
  4: 'text-[var(--tone-4)]',
  5: 'text-[var(--tone-5)]',
};

const FEEDBACK_UNDERLINE: Record<PhonemeStatus, string> = {
  correct: 'border-b-2 border-emerald-500/70 bg-emerald-500/8',
  tone_error: 'border-b-2 border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200',
  near_phonetic: 'border-b-2 border-orange-500 bg-orange-500/15 text-orange-800 dark:text-orange-200',
  wrong: 'border-b-2 border-red-500 bg-red-500/15 text-red-700 dark:text-red-300',
  missing: 'border-b-2 border-dashed border-red-500 bg-red-500/10 text-red-600 dark:text-red-300',
};

export const InteractiveSentence: React.FC<InteractiveSentenceProps> = ({
  tokens,
  showPinyin,
  pinyinOpacity = 1,
  hideHanzi = false,
  wordFeedback,
  onSelectToken,
}) => {
  const fbMap = new Map<number, WordPronunciationFeedback>();
  if (wordFeedback) {
    for (const wf of wordFeedback) {
      fbMap.set(wf.tokenIndex, wf);
    }
  }

  if (hideHanzi) {
    return (
      <div className="py-6 px-4 rounded-2xl bg-[var(--bg-subtle)] border border-dashed border-[var(--border-ink)] text-center">
        <div className="text-sm font-bold text-[var(--text-muted)]">
          Chế độ kiểm tra phản xạ: Đã ẩn chữ Hán & Pinyin
        </div>
        <div className="text-xs text-[var(--text-muted)] mt-1">
          Hãy nhìn nghĩa tiếng Việt bên dưới và đọc thành tiếng câu tiếng Trung tương ứng!
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-end justify-center gap-x-1.5 gap-y-2 py-1.5 sm:gap-x-2 sm:gap-y-3 sm:py-3 select-none">
      {tokens.map((tok, idx) => {
        if (tok.isPunctuation) {
          return (
            <span
              key={`p-${idx}`}
              className="font-hanzi text-2xl sm:text-4xl font-medium text-[var(--text-muted)] pb-0.5 sm:pb-1"
            >
              {tok.text}
            </span>
          );
        }

        const fb = fbMap.get(idx);
        const primaryTone = tok.toneNumbers[0] || 5;
        const toneColor = TONE_TEXT_COLOR[primaryTone] || TONE_TEXT_COLOR[5];
        const statusClass = fb ? FEEDBACK_UNDERLINE[fb.status] : '';

        return (
          <button
            key={`t-${idx}-${tok.text}`}
            type="button"
            onClick={() => onSelectToken(tok)}
            title={
              tok.meaningVi
                ? `${tok.text}: ${tok.meaningVi} (Bấm để xem cách viết & nghĩa)`
                : `Bấm để xem cách viết & nghĩa "${tok.text}"`
            }
            className={`group flex flex-col items-center px-1 sm:px-1.5 py-0.5 sm:py-1 rounded-xl transition-all hover:bg-[var(--bg-subtle)] cursor-pointer ${statusClass}`}
          >
            {showPinyin && (
              <span
                className={`text-[11px] sm:text-sm font-semibold tracking-wide mb-0.5 transition-opacity ${toneColor}`}
                style={{ opacity: pinyinOpacity }}
              >
                {tok.pinyin}
              </span>
            )}
            <span
              className={`font-hanzi text-[28px] sm:text-5xl font-semibold leading-tight tracking-wide ${
                tok.isTargetWord && !fb
                  ? 'underline decoration-[#C83E2B]/35 decoration-2 underline-offset-4'
                  : ''
              }`}
            >
              {tok.text}
            </span>
            {fb && fb.status !== 'correct' && (
              <span className="text-[10px] font-bold mt-0.5 text-red-600 dark:text-red-400">
                {fb.status === 'tone_error'
                  ? 'Sai thanh'
                  : fb.status === 'near_phonetic'
                  ? 'Lệch âm'
                  : fb.status === 'missing'
                  ? 'Thiếu từ'
                  : 'Đọc sai'}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
