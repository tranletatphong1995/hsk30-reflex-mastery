import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Mic,
  MicOff,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import type {
  ExamAnswerRecord,
  ExamAttempt,
  ExamQuestion,
  PronunciationResult,
  SentenceItem,
} from '../../types';
import {
  evaluatePronunciation,
  WebSpeechRecognizer,
} from '../../modules/speech';
import { Badge, Button, Card } from '../ui';
import { HanziStrokeCanvas } from '../writing';

interface ExamRunnerProps {
  attempt: ExamAttempt;
  sentences: SentenceItem[];
  onSpeak: (text: string, rate?: number) => void;
  onFinishAttempt: (completedAttempt: ExamAttempt) => void;
  onCancel: () => void;
}

export const ExamRunner: React.FC<ExamRunnerProps> = ({
  attempt,
  sentences,
  onSpeak,
  onFinishAttempt,
  onCancel,
}) => {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, ExamAnswerRecord>>({});

  // Section states
  const [isListening, setIsListening] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [pronRes, setPronRes] = useState<PronunciationResult | null>(null);
  const [selectedMc, setSelectedMc] = useState<number | null>(null);
  const [pickedTiles, setPickedTiles] = useState<number[]>([]);

  const question: ExamQuestion | undefined = attempt.questions[currentIdx];

  const availableTileIndices = useMemo(() => {
    if (!question?.shuffledTokens) return [];
    return question.shuffledTokens
      .map((_, i) => i)
      .filter((i) => !pickedTiles.includes(i));
  }, [question, pickedTiles]);

  if (!question) return null;

  const currentAnswer = answers[question.id];
  const isLast = currentIdx >= attempt.questions.length - 1;

  const saveAnswer = (record: ExamAnswerRecord) => {
    setAnswers((prev) => ({ ...prev, [question.id]: record }));
  };

  const resetLocalInputs = () => {
    setPronRes(null);
    setMicNote(null);
    setSelectedMc(null);
    setPickedTiles([]);
  };

  const handleNext = () => {
    if (isLast) {
      onFinishAttempt({ ...attempt, answers });
    } else {
      setCurrentIdx((i) => i + 1);
      resetLocalInputs();
    }
  };

  const handleSpeakQuestion = () => {
    if (!question.targetChinese) return;
    setMicNote(null);
    const rec = new WebSpeechRecognizer();
    const ok = rec.start({
      onStart: () => setIsListening(true),
      onFinal: (alts) => {
        setIsListening(false);
        const sourceSentence = sentences.find((s) => s.id === question.sourceSentenceId);
        const res = evaluatePronunciation(
          question.targetChinese!,
          sourceSentence?.tokens || [],
          alts
        );
        setPronRes(res);
        saveAnswer({
          questionId: question.id,
          isCorrect: res.nativeScore >= 75,
          score: res.nativeScore,
          userAnswerSummary: res.transcript,
        });
      },
      onError: (_code, msg) => {
        setIsListening(false);
        setMicNote(msg);
      },
      onEnd: () => setIsListening(false),
    });
    if (!ok) setIsListening(false);
  };

  const handlePickMc = (idx: number) => {
    setSelectedMc(idx);
    const correct = idx === question.correctOptionIndex;
    saveAnswer({
      questionId: question.id,
      isCorrect: correct,
      score: correct ? 100 : 0,
      userAnswerSummary: question.options?.[idx] || '',
    });
  };

  const handleConfirmReorder = () => {
    if (!question.shuffledTokens || !question.correctTokensOrder) return;
    const assembled = pickedTiles.map((i) => question.shuffledTokens![i]).join('');
    const target = question.correctTokensOrder.join('');
    const correct = assembled === target;
    saveAnswer({
      questionId: question.id,
      isCorrect: correct,
      score: correct ? 100 : 0,
      userAnswerSummary: assembled,
    });
  };

  return (
    <Card padding="lg" className="space-y-5">
      {/* Header Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-ink)]">
        <div className="space-y-0.5">
          <Badge tone="cinnabar">{question.sectionTitleVi}</Badge>
          <div className="text-xs text-[var(--text-muted)]">
            Câu {currentIdx + 1} / {attempt.questions.length} • Mã đề #{attempt.seed % 10000}
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Thoát bài thi
        </Button>
      </div>

      {/* Progress Bar */}
      <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
        <div
          className="h-full bg-[var(--cinnabar)] transition-all duration-300"
          style={{ width: `${((currentIdx + 1) / attempt.questions.length) * 100}%` }}
        />
      </div>

      <div className="space-y-4">
        <h3 className="text-base sm:text-lg font-bold text-[var(--text-ink)]">
          {question.promptVi}
        </h3>

        {/* Section 1: Pronunciation No Pinyin */}
        {question.section === 'pronunciation_no_pinyin' && (
          <div className="space-y-4 text-center">
            <div className="p-5 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-ink)]">
              <div className="font-hanzi text-3xl sm:text-4xl font-bold">
                {question.targetChinese}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-2">
                (Đã ẩn hoàn toàn Pinyin — đọc chuẩn ≥ 75%)
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant={isListening ? 'danger' : 'primary'}
                size="lg"
                onClick={handleSpeakQuestion}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {isListening ? 'Đang nghe...' : 'Bấm để đọc câu thi'}
              </Button>
              <Button
                variant="outline"
                size="md"
                onClick={() =>
                  saveAnswer({
                    questionId: question.id,
                    isCorrect: true,
                    score: 85,
                    userAnswerSummary: '(Tự chấm đạt)',
                  })
                }
              >
                Tự đọc chuẩn (khi không dùng mic)
              </Button>
            </div>

            {micNote && (
              <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 p-2.5 rounded-xl">
                {micNote}
              </div>
            )}

            {pronRes && (
              <div className="p-3 rounded-xl bg-[var(--bg-subtle)] text-xs">
                Kết quả ghi nhận: <strong>{pronRes.nativeScore}%</strong> — {pronRes.summaryVi}
              </div>
            )}
          </div>
        )}

        {/* Section 2: Meaning Reflex */}
        {question.section === 'meaning_reflex' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div className="font-hanzi text-2xl sm:text-3xl font-bold">
                {question.targetChinese}
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onSpeak(question.targetChinese || '', 1.0)}
              >
                <Volume2 className="w-4 h-4" />
                Nghe câu
              </Button>
            </div>

            <div className="space-y-2">
              {question.options?.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handlePickMc(idx)}
                  className={`w-full text-left p-3.5 rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
                    selectedMc === idx
                      ? 'border-[var(--cinnabar)] bg-[#C83E2B]/10 text-[var(--cinnabar)]'
                      : 'border-[var(--border-ink)] bg-[var(--bg-surface)] hover:border-[var(--cinnabar)]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Section 3: Grammar & Sentence Reorder */}
        {question.section === 'grammar_reorder' && question.shuffledTokens && (
          <div className="space-y-4">
            {/* Answer Zone */}
            <div className="min-h-16 p-3.5 rounded-2xl bg-[var(--bg-subtle)] border-2 border-dashed border-[var(--border-ink)] flex flex-wrap items-center gap-2">
              {pickedTiles.length === 0 ? (
                <span className="text-xs text-[var(--text-muted)]">
                  Bấm vào từng thẻ chữ Hán bên dưới theo đúng trật tự ngữ pháp...
                </span>
              ) : (
                pickedTiles.map((tileIdx, orderIdx) => (
                  <button
                    key={`${tileIdx}-${orderIdx}`}
                    type="button"
                    onClick={() =>
                      setPickedTiles((prev) => prev.filter((_, idx) => idx !== orderIdx))
                    }
                    className="px-3 py-1.5 rounded-xl bg-[var(--cinnabar)] text-white font-hanzi text-xl font-bold cursor-pointer"
                  >
                    {question.shuffledTokens![tileIdx]}
                  </button>
                ))
              )}
            </div>

            {/* Source Tiles */}
            <div className="flex flex-wrap gap-2">
              {availableTileIndices.map((tileIdx) => (
                <button
                  key={tileIdx}
                  type="button"
                  onClick={() => setPickedTiles((prev) => [...prev, tileIdx])}
                  className="px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-ink)] hover:border-[var(--cinnabar)] font-hanzi text-xl font-bold cursor-pointer shadow-xs"
                >
                  {question.shuffledTokens![tileIdx]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setPickedTiles([])}>
                <RotateCcw className="w-3.5 h-3.5" />
                Xếp lại
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={pickedTiles.length !== question.shuffledTokens.length}
                onClick={handleConfirmReorder}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Chốt câu trả lời
              </Button>
            </div>
          </div>
        )}

        {/* Section 4: Hanzi Stroke Writing */}
        {question.section === 'hanzi_writing' && question.targetChar && (
          <div className="space-y-3 text-center">
            <HanziStrokeCanvas
              word={question.targetChar}
              size={220}
              initialMode="quiz"
              onQuizComplete={({ totalMistakes }) => {
                const passed = totalMistakes <= 2;
                saveAnswer({
                  questionId: question.id,
                  isCorrect: passed,
                  score: passed ? Math.max(80, 100 - totalMistakes * 8) : 40,
                  userAnswerSummary: `Viết "${question.targetChar}" (nhầm ${totalMistakes} nét)`,
                });
              }}
            />
          </div>
        )}
      </div>

      {/* Footer Next */}
      <div className="pt-4 border-t border-[var(--border-ink)] flex items-center justify-between gap-2">
        <div className="text-xs font-semibold">
          {currentAnswer ? (
            <span className="text-[var(--jade)]">Đã ghi nhận câu trả lời!</span>
          ) : (
            <span className="text-[var(--text-muted)]">Hoàn thành câu này để tiếp tục</span>
          )}
        </div>

        <Button
          variant={currentAnswer ? 'jade' : 'secondary'}
          disabled={!currentAnswer}
          onClick={handleNext}
        >
          {isLast ? 'Nộp bài & Chấm điểm' : 'Câu tiếp theo'}
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </Card>
  );
};
