import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, EyeOff, Headphones, Mic, Volume2 } from 'lucide-react';
import type { PronunciationResult, SentenceItem } from '../../types';
import { evaluatePronunciation, WebSpeechRecognizer } from '../../modules/speech';
import { Badge, Button, ModalSheet } from '../ui';

interface RecallTestModalProps {
  open: boolean;
  onClose: () => void;
  sentence: SentenceItem;
  allSentences: SentenceItem[];
  onSpeak: (text: string, rate?: number) => void;
  onResult: (passed: boolean) => void;
}

type TestTab = 'vi_to_zh_speak' | 'listen_meaning' | 'hanzi_no_pinyin';

export const RecallTestModal: React.FC<RecallTestModalProps> = ({
  open,
  onClose,
  sentence,
  allSentences,
  onSpeak,
  onResult,
}) => {
  const [tab, setTab] = useState<TestTab>('vi_to_zh_speak');
  const [isListening, setIsListening] = useState(false);
  const [evalRes, setEvalRes] = useState<PronunciationResult | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [revealedAnswer, setRevealedAnswer] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setEvalRes(null);
      setSelectedIdx(null);
      setRevealedAnswer(false);
      setStatusMsg(null);
    }
  }, [open, sentence.id, tab]);

  const mcOptions = useMemo(() => {
    const others = allSentences.filter((s) => s.id !== sentence.id);
    const distractors: string[] = [];
    for (let i = 0; i < others.length && distractors.length < 3; i++) {
      const idx = (sentence.index * 11 + i * 5) % others.length;
      const candidate = others[idx]?.vietnamese;
      if (candidate && candidate !== sentence.vietnamese && !distractors.includes(candidate)) {
        distractors.push(candidate);
      }
    }
    const items = [
      { text: sentence.vietnamese, correct: true },
      ...distractors.map((t) => ({ text: t, correct: false })),
    ];
    const rot = (sentence.index + 1) % items.length;
    return [...items.slice(rot), ...items.slice(0, rot)];
  }, [sentence, allSentences]);

  const handleSpeakTest = () => {
    setEvalRes(null);
    setStatusMsg(null);
    const rec = new WebSpeechRecognizer();
    const ok = rec.start({
      onStart: () => setIsListening(true),
      onFinal: (alts) => {
        setIsListening(false);
        const res = evaluatePronunciation(sentence.chinese, sentence.tokens, alts);
        setEvalRes(res);
        const passed = res.nativeScore >= 75;
        onResult(passed);
      },
      onError: (_c, msg) => {
        setIsListening(false);
        setStatusMsg(msg);
      },
      onEnd: () => setIsListening(false),
    });
    if (!ok) setIsListening(false);
  };

  const handleMcSelect = (idx: number) => {
    setSelectedIdx(idx);
    const passed = Boolean(mcOptions[idx]?.correct);
    onResult(passed);
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Chế độ Test Thuộc Lòng & Phản Xạ"
      subtitle="Kiểm tra xem bạn đã thật sự thuộc âm, chữ và nghĩa của câu chưa (Không Pinyin)"
      maxWidthClass="sm:max-w-lg"
    >
      <div className="space-y-4">
        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--bg-subtle)]">
          <button
            type="button"
            onClick={() => setTab('vi_to_zh_speak')}
            className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              tab === 'vi_to_zh_speak'
                ? 'bg-[var(--bg-surface)] text-[var(--cinnabar)] shadow-sm'
                : 'text-[var(--text-muted)]'
            }`}
          >
            Nhớ Nghĩa → Đọc
          </button>
          <button
            type="button"
            onClick={() => setTab('listen_meaning')}
            className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              tab === 'listen_meaning'
                ? 'bg-[var(--bg-surface)] text-[var(--cinnabar)] shadow-sm'
                : 'text-[var(--text-muted)]'
            }`}
          >
            Nghe → Chọn Nghĩa
          </button>
          <button
            type="button"
            onClick={() => setTab('hanzi_no_pinyin')}
            className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              tab === 'hanzi_no_pinyin'
                ? 'bg-[var(--bg-surface)] text-[var(--cinnabar)] shadow-sm'
                : 'text-[var(--text-muted)]'
            }`}
          >
            Chữ Hán → Nghĩa
          </button>
        </div>

        {/* Tab 1: Vietnamese -> Speak Chinese (Hidden Hanzi) */}
        {tab === 'vi_to_zh_speak' && (
          <div className="space-y-4 text-center">
            <div className="p-4 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-ink)]">
              <div className="text-xs font-semibold text-[var(--text-muted)] mb-1 flex items-center justify-center gap-1">
                <EyeOff className="w-3.5 h-3.5" />
                Đã ẩn chữ Hán & Pinyin — Bật phản xạ nói tiếng Trung:
              </div>
              <div className="text-lg sm:text-xl font-bold text-[var(--text-ink)]">
                "{sentence.vietnamese}"
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant={isListening ? 'danger' : 'primary'}
                size="lg"
                onClick={handleSpeakTest}
              >
                <Mic className="w-4 h-4" />
                {isListening ? 'Đang nghe câu trả lời...' : 'Nói bằng tiếng Trung'}
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => setRevealedAnswer((v) => !v)}
              >
                {revealedAnswer ? 'Ẩn đáp án' : 'Xem đáp án'}
              </Button>
            </div>

            {revealedAnswer && (
              <div className="p-3 rounded-xl bg-[var(--bg-subtle)]">
                <div className="font-hanzi text-2xl font-bold">{sentence.chinese}</div>
                <div className="text-xs text-[var(--text-muted)] mt-1">{sentence.pinyin}</div>
              </div>
            )}

            {statusMsg && (
              <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 p-2.5 rounded-xl">
                {statusMsg}
              </div>
            )}

            {evalRes && (
              <div
                className={`p-3 rounded-xl border text-left space-y-1 ${
                  evalRes.nativeScore >= 75
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-red-500/10 border-red-500/30'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Badge tone={evalRes.nativeScore >= 75 ? 'jade' : 'red'}>
                    {evalRes.nativeScore >= 75 ? 'ĐẠT PHẢN XẠ!' : 'CHƯA ĐẠT'} ({evalRes.nativeScore}%)
                  </Badge>
                  <span className="font-hanzi text-sm font-semibold">{sentence.chinese}</span>
                </div>
                <p className="text-xs text-[var(--text-muted)]">{evalRes.summaryVi}</p>
              </div>
            )}

            <div className="pt-2 border-t border-[var(--border-ink)] flex justify-center">
              <Button
                variant="jade"
                size="sm"
                onClick={() => {
                  onResult(true);
                  onClose();
                }}
              >
                <CheckCircle2 className="w-4 h-4" />
                Xác nhận đã thuộc câu này
              </Button>
            </div>
          </div>
        )}

        {/* Tab 2: Listen -> Choose Meaning */}
        {tab === 'listen_meaning' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[var(--bg-subtle)] text-center space-y-3">
              <div className="text-xs font-semibold text-[var(--text-muted)]">
                Nghe giọng bản xứ (không nhìn chữ) và chọn đúng nghĩa tiếng Việt:
              </div>
              <div className="flex justify-center gap-2">
                <Button variant="primary" onClick={() => onSpeak(sentence.chinese, 1.0)}>
                  <Headphones className="w-4 h-4" />
                  Nghe câu mẫu
                </Button>
                <Button variant="secondary" onClick={() => onSpeak(sentence.chinese, 0.7)}>
                  <Volume2 className="w-4 h-4" />
                  Nghe chậm 0.7x
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              {mcOptions.map((opt, idx) => {
                const picked = selectedIdx === idx;
                let cls =
                  'border-[var(--border-ink)] bg-[var(--bg-surface)] hover:border-[var(--cinnabar)]';
                if (selectedIdx !== null) {
                  if (opt.correct) {
                    cls = 'border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200';
                  } else if (picked) {
                    cls = 'border-red-500 bg-red-500/12 text-red-700 dark:text-red-300';
                  }
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleMcSelect(idx)}
                    className={`w-full text-left p-3 rounded-xl border text-sm font-medium transition-all cursor-pointer ${cls}`}
                  >
                    {opt.text}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 3: Hanzi No Pinyin -> Choose Meaning */}
        {tab === 'hanzi_no_pinyin' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[var(--bg-subtle)] text-center">
              <div className="text-xs font-semibold text-[var(--text-muted)] mb-2">
                Nhìn mặt chữ Hán (Không Pinyin) và chọn nghĩa đúng:
              </div>
              <div className="font-hanzi text-3xl font-bold text-[var(--text-ink)]">
                {sentence.chinese}
              </div>
            </div>

            <div className="space-y-2">
              {mcOptions.map((opt, idx) => {
                const picked = selectedIdx === idx;
                let cls =
                  'border-[var(--border-ink)] bg-[var(--bg-surface)] hover:border-[var(--cinnabar)]';
                if (selectedIdx !== null) {
                  if (opt.correct) {
                    cls = 'border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200';
                  } else if (picked) {
                    cls = 'border-red-500 bg-red-500/12 text-red-700 dark:text-red-300';
                  }
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleMcSelect(idx)}
                    className={`w-full text-left p-3 rounded-xl border text-sm font-medium transition-all cursor-pointer ${cls}`}
                  >
                    {opt.text}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </ModalSheet>
  );
};
