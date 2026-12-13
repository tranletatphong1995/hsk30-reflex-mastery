import React, { useMemo } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import type { SentenceItem } from '../../types';
import { Card } from '../ui';

interface MicroMeaningFlashProps {
  sentence: SentenceItem;
  allSentences: SentenceItem[];
  onVerified: () => void;
}

/**
 * Every 10 reps in the no-Pinyin zone (rep 30..100), quickly verifies
 * that the learner remembers the exact meaning of the Hanzi sentence
 * rather than reciting mechanically.
 */
export const MicroMeaningFlash: React.FC<MicroMeaningFlashProps> = ({
  sentence,
  allSentences,
  onVerified,
}) => {
  const [wrongMsg, setWrongMsg] = React.useState(false);

  const options = useMemo(() => {
    const distractors = allSentences
      .filter((s) => s.id !== sentence.id)
      .slice(0, 12);
    const picked: string[] = [];
    for (let i = 0; i < distractors.length && picked.length < 2; i++) {
      const idx = (sentence.index * 7 + i * 3) % distractors.length;
      const cand = distractors[idx]?.vietnamese;
      if (cand && cand !== sentence.vietnamese && !picked.includes(cand)) {
        picked.push(cand);
      }
    }
    const list = [
      { text: sentence.vietnamese, correct: true },
      ...picked.map((t) => ({ text: t, correct: false })),
    ];
    // Deterministic rotate by index
    const shift = sentence.index % list.length;
    return [...list.slice(shift), ...list.slice(0, shift)];
  }, [sentence, allSentences]);

  return (
    <Card
      padding="sm"
      className="border-amber-500/40 bg-amber-500/10 space-y-2.5"
    >
      <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
        <Sparkles className="w-4 h-4 shrink-0" />
        <span>Kiểm tra nhanh nghĩa câu (Mốc mỗi 10 lần không Pinyin):</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {options.map((opt, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => {
              if (opt.correct) {
                setWrongMsg(false);
                onVerified();
              } else {
                setWrongMsg(true);
              }
            }}
            className="text-left p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-ink)] hover:border-[var(--cinnabar)] text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <span>{opt.text}</span>
          </button>
        ))}
      </div>
      {wrongMsg && (
        <div className="text-xs font-semibold text-red-600 dark:text-red-400">
          Chưa đúng rồi! Hãy nhìn kỹ lại chữ Hán và chọn đúng nghĩa để đọc tiếp nhé.
        </div>
      )}
    </Card>
  );
};
