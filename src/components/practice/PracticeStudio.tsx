import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  GraduationCap,
  HelpCircle,
  Lock,
  Mic,
  MicOff,
  PenTool,
  Repeat,
  RotateCw,
  Volume2,
} from 'lucide-react';
import type {
  LevelDataset,
  PronunciationResult,
  SentenceItem,
  SentenceToken,
} from '../../types';
import { LEARNING_RULES } from '../../config/appConfig';
import { lookupVocabAcrossLoaded } from '../../data/curriculumLoader';
import { canAdvanceSentence, getScaffoldingState } from '../../modules/srs';
import { getNextUnresolvedRemediation } from '../../modules/exam';
import {
  useKeyboardShortcuts,
  useLearningStore,
  usePronunciation,
  useTts,
} from '../../hooks';
import {
  Badge,
  Button,
  Card,
  ModalSheet,
  ProgressRing,
  WaveformBars,
} from '../ui';
import { HanziStrokeCanvas, WordInspectorModal } from '../writing';
import { InteractiveSentence } from './InteractiveSentence';
import { PronunciationPanel } from './PronunciationPanel';
import { MicroMeaningFlash } from './MicroMeaningFlash';
import { WaveReviewBanner } from './WaveReviewBanner';
import { RecallTestModal } from './RecallTestModal';

interface PracticeStudioProps {
  dataset: LevelDataset;
  onGoToExam: () => void;
  onOpenSettings: () => void;
}

export const PracticeStudio: React.FC<PracticeStudioProps> = ({
  dataset,
  onGoToExam,
  onOpenSettings,
}) => {
  const { state, dispatch } = useLearningStore();
  const levelProgress = state.levels[dataset.level];

  // Mode detection: 1. Remediation > 2. Wave Review Gate > 3. Normal 100-Rep Learning
  const activeRemediation = useMemo(
    () => getNextUnresolvedRemediation(levelProgress.activeRemediation),
    [levelProgress.activeRemediation]
  );

  const activeWaveGate = !activeRemediation ? levelProgress.activeWaveGate : null;
  const activeWaveTask = activeWaveGate
    ? activeWaveGate.tasks[activeWaveGate.activeTaskIndex]
    : null;

  const activeSentence: SentenceItem = useMemo(() => {
    if (activeRemediation) {
      return (
        dataset.sentences.find((s) => s.id === activeRemediation.sentenceId) ||
        dataset.sentences[0]
      );
    }
    if (activeWaveTask) {
      return (
        dataset.sentences.find((s) => s.id === activeWaveTask.sentenceId) ||
        dataset.sentences[0]
      );
    }
    const idx = Math.min(
      Math.max(0, levelProgress.currentSentenceIndex),
      Math.max(0, dataset.sentences.length - 1)
    );
    return dataset.sentences[idx];
  }, [activeRemediation, activeWaveTask, dataset.sentences, levelProgress.currentSentenceIndex]);

  const sentenceProgress = levelProgress.sentenceProgress[activeSentence.id];
  const grammarPoint = useMemo(
    () => dataset.grammar.find((g) => g.id === activeSentence.grammarId),
    [dataset.grammar, activeSentence.grammarId]
  );

  // Determine rep counters & scaffolding
  const isRemediationMode = Boolean(activeRemediation);
  const isWaveMode = Boolean(activeWaveGate && activeWaveTask);

  const completedReps = isRemediationMode
    ? activeRemediation!.completedReps
    : isWaveMode
    ? activeWaveTask!.completedReps
    : sentenceProgress?.repCount || 0;

  const targetReps = isRemediationMode
    ? activeRemediation!.requiredRemediationReps
    : isWaveMode
    ? activeWaveTask!.requiredReps
    : LEARNING_RULES.TARGET_REPS;

  const scaffolding = useMemo(
    () =>
      getScaffoldingState(completedReps, {
        forceNoPinyin: isRemediationMode || isWaveMode,
      }),
    [completedReps, isRemediationMode, isWaveMode]
  );

  const [inspectedToken, setInspectedToken] = useState<SentenceToken | null>(null);
  const [recallModalOpen, setRecallModalOpen] = useState(false);
  const [meaningRevealedLate, setMeaningRevealedLate] = useState(false);
  const [microFlashClearedAtRep, setMicroFlashClearedAtRep] = useState<number>(-1);
  const [remediationWritingOpen, setRemediationWritingOpen] = useState(false);
  const [waveWritingOpen, setWaveWritingOpen] = useState(false);
  const [showMobileGrammar, setShowMobileGrammar] = useState(false);

  useEffect(() => {
    setMicroFlashClearedAtRep(-1);
    setMeaningRevealedLate(false);
  }, [activeSentence.id]);

  const { isSpeaking, speak } = useTts(
    state.settings.ttsRate,
    state.settings.ttsVoiceName
  );

  const handleEvaluated = useCallback(
    (result: PronunciationResult) => {
      if (isRemediationMode && activeRemediation) {
        dispatch({
          type: 'RECORD_REMEDIATION_REP',
          level: dataset.level,
          sentenceId: activeRemediation.sentenceId,
          nativeScore: result.nativeScore,
        });
        return;
      }

      if (isWaveMode && activeWaveTask) {
        dispatch({
          type: 'RECORD_WAVE_REP',
          level: dataset.level,
          sentenceId: activeWaveTask.sentenceId,
          nativeScore: result.nativeScore,
        });
        return;
      }

      dispatch({
        type: 'RECORD_SENTENCE_REP',
        level: dataset.level,
        sentenceId: activeSentence.id,
        sentenceIndex: activeSentence.index,
        nativeScore: result.nativeScore,
      });
    },
    [
      isRemediationMode,
      activeRemediation,
      isWaveMode,
      activeWaveTask,
      dispatch,
      dataset.level,
      activeSentence.id,
      activeSentence.index,
    ]
  );

  const {
    isListening,
    isAssessing,
    interimTranscript,
    volumeBars,
    lastResult,
    setLastResult,
    micError,
    failoverNotice,
    engineResolution,
    capability,
    toggleListening,
    stopListening,
  } = usePronunciation({
    targetChinese: activeSentence.chinese,
    targetPinyin: activeSentence.pinyin,
    tokens: activeSentence.tokens,
    autoLoop: state.settings.autoLoopMic,
    isTtsSpeaking: isSpeaking,
    onEvaluated: handleEvaluated,
  });

  // Fallback self-shadowing rep (when user is in an environment without SpeechRecognition or prefers manual pacing)
  const handleManualPracticeRep = () => {
    const simulatedScore = 82;
    const synthResult: PronunciationResult = {
      nativeScore: simulatedScore,
      syllableScore: 84,
      toneScore: 80,
      fluencyScore: 82,
      asrConfidence: 80,
      transcript: activeSentence.chinese,
      isPassable: true,
      summaryVi:
        'Đã ghi nhận 1 lượt tự đọc theo nhịp bản xứ (khuyên dùng micro tự động trên Chrome/Edge/Safari để phân tích từng thanh điệu).',
      wordFeedback: [],
      characterFeedback: [],
      wrongWords: [],
      timestamp: Date.now(),
    };
    setLastResult(synthResult);
    handleEvaluated(synthResult);
  };

  useKeyboardShortcuts({
    onToggleMic: toggleListening,
    onPlayNormal: () => speak(activeSentence.chinese, state.settings.ttsRate),
    onPlaySlow: () => speak(activeSentence.chinese, 0.7),
    onOpenTest: () => setRecallModalOpen(true),
    disabled: Boolean(inspectedToken || recallModalOpen || remediationWritingOpen || waveWritingOpen),
  });

  const inspectedVocab = useMemo(() => {
    if (!inspectedToken) return undefined;
    return (
      dataset.vocab.find(
        (v) =>
          (inspectedToken.vocabId && v.vocabId === inspectedToken.vocabId) ||
          v.hanzi === inspectedToken.text
      ) || lookupVocabAcrossLoaded(inspectedToken.text, inspectedToken.vocabId)
    );
  }, [inspectedToken, dataset.vocab]);

  const showMicroFlash =
    !isRemediationMode &&
    !isWaveMode &&
    scaffolding.meaningPromptRequired &&
    microFlashClearedAtRep !== completedReps;

  const canGoNextNormal =
    !isRemediationMode && !isWaveMode && canAdvanceSentence(completedReps);

  const waveTaskDone =
    isWaveMode &&
    activeWaveTask &&
    activeWaveTask.completedReps >= activeWaveTask.requiredReps &&
    activeWaveTask.recallCompleted &&
    activeWaveTask.writingCompleted;

  const isLastSentenceInLevel = activeSentence.index >= dataset.sentences.length - 1;

  const handleAdvanceNormal = () => {
    stopListening();
    setLastResult(null);
    setMeaningRevealedLate(false);
    dispatch({
      type: 'ADVANCE_FROM_SENTENCE',
      level: dataset.level,
      sentenceId: activeSentence.id,
      sentenceIndex: activeSentence.index,
      totalSentencesInLevel: dataset.sentences.length,
    });
  };

  const handleAdvanceWave = () => {
    stopListening();
    setLastResult(null);
    dispatch({
      type: 'ADVANCE_WAVE_TASK',
      level: dataset.level,
      totalSentencesInLevel: dataset.sentences.length,
    });
  };

  return (
    <div className="space-y-3 sm:space-y-4 pb-24 lg:pb-0">
      {/* Top Context Bar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge tone="cinnabar">
            HSK {dataset.level} • Bài {activeSentence.unit}: {activeSentence.unitTitle}
          </Badge>
          <Badge tone="neutral">
            Câu {activeSentence.index + 1}/{dataset.sentences.length}
          </Badge>
          {!scaffolding.showPinyin && (
            <Badge tone="amber">Đã ẩn Pinyin (Mốc ≥30)</Badge>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onOpenSettings}
            title={engineResolution.reasonVi}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              engineResolution.engine === 'gemini'
                ? 'bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/30'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
            }`}
          >
            {engineResolution.engine === 'gemini' ? (
              <span>
                Gemini Khắt Khe • Còn {engineResolution.remainingRequests}/
                {state.geminiQuota.dailyRequestLimit} lượt
              </span>
            ) : engineResolution.isRpmCooldown ? (
              <span>Tạm Free • Về Gemini sau {engineResolution.rpmRemainingSec}s</span>
            ) : engineResolution.hasCredentials && state.geminiQuota.dailyExhausted ? (
              <span>
                Tự chuyển Free • Reset Gemini sau {engineResolution.resetCountdownVi}
              </span>
            ) : (
              <span>Chế độ Free • Bật Gemini (Không cần thẻ)</span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              dispatch({
                type: 'UPDATE_SETTINGS',
                patch: { autoLoopMic: !state.settings.autoLoopMic },
              })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              state.settings.autoLoopMic
                ? 'bg-[var(--cinnabar)] text-white border-[var(--cinnabar)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-ink)]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            Đọc liên hoàn 100x: {state.settings.autoLoopMic ? 'BẬT' : 'TẮT'}
          </button>
        </div>
      </div>

      {/* Mode 1: Remediation Lock Banner */}
      {isRemediationMode && activeRemediation && (
        <Card
          padding="sm"
          className="border-red-500/40 bg-red-500/10 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs sm:text-sm font-extrabold text-red-700 dark:text-red-300">
                Vá lỗ hổng kiến thức bắt buộc ({levelProgress.activeRemediation.filter((i) => !i.resolved).length} điểm còn lại)
              </div>
              <div className="text-xs text-[var(--text-ink)] mt-0.5">
                {activeRemediation.reasonVi}
              </div>
            </div>
            <Badge tone="red">
              {activeRemediation.completedReps}/{activeRemediation.requiredRemediationReps} lần (TB ≥ 80%)
            </Badge>
          </div>
          {activeRemediation.requiresWritingQuiz && !activeRemediation.writingPassed && (
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-red-500/20">
              <span className="text-xs font-semibold text-red-700 dark:text-red-300">
                Cần viết lại đúng bút thuận chữ "{activeRemediation.targetChar}":
              </span>
              <Button
                variant="danger"
                size="sm"
                onClick={() => setRemediationWritingOpen(true)}
              >
                <PenTool className="w-3.5 h-3.5" />
                Viết chữ "{activeRemediation.targetChar}"
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Mode 2: Multi-Wave Review Banner */}
      {isWaveMode && activeWaveGate && activeWaveTask && (
        <WaveReviewBanner gate={activeWaveGate} activeTask={activeWaveTask} />
      )}

      {/* Main Learning Card */}
      <Card padding="none" className="p-3.5 sm:p-6 space-y-3.5 sm:space-y-5">
        {/* Mobile Slim Progress Strip */}
        <div className="sm:hidden space-y-2 pb-2.5 border-b border-[var(--border-ink)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`px-2 py-0.5 rounded-lg text-xs font-extrabold text-white shrink-0 ${
                  completedReps >= targetReps
                    ? 'bg-[var(--jade)]'
                    : scaffolding.showPinyin
                    ? 'bg-[var(--cinnabar)]'
                    : 'bg-[var(--amber)]'
                }`}
              >
                {completedReps}/{targetReps}
              </span>
              <span className="text-xs font-bold text-[var(--text-ink)] truncate">
                {isRemediationMode
                  ? 'Vá lỗ hổng (Không Pinyin)'
                  : isWaveMode
                  ? `${activeWaveTask?.labelVi}`
                  : scaffolding.phaseLabelVi}
              </span>
            </div>
            <span className="text-xs font-extrabold text-[var(--jade)] shrink-0">
              TB: {sentenceProgress?.scoreCount ? `${sentenceProgress.avgNativeScore}%` : '--'}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                completedReps >= targetReps
                  ? 'bg-[var(--jade)]'
                  : scaffolding.showPinyin
                  ? 'bg-[var(--cinnabar)]'
                  : 'bg-[var(--amber)]'
              }`}
              style={{
                width: `${Math.min(100, Math.round((completedReps / Math.max(1, targetReps)) * 100))}%`,
              }}
            />
          </div>
        </div>

        {/* Desktop/Tablet Progress Ring + Scaffolding Stage */}
        <div className="hidden sm:flex items-center justify-between gap-4 pb-4 border-b border-[var(--border-ink)]">
          <div className="flex items-center gap-3.5 min-w-0">
            <ProgressRing
              value={completedReps}
              max={targetReps}
              size={76}
              color={
                completedReps >= targetReps
                  ? 'var(--jade)'
                  : scaffolding.showPinyin
                  ? 'var(--cinnabar)'
                  : 'var(--amber)'
              }
              label={`${completedReps}/${targetReps}`}
              sublabel="lần đọc"
            />
            <div className="min-w-0 space-y-1">
              <div className="text-sm font-extrabold text-[var(--text-ink)]">
                {isRemediationMode
                  ? 'Chế độ Vá lỗ hổng (Không Pinyin)'
                  : isWaveMode
                  ? `${activeWaveTask?.labelVi} (Không Pinyin)`
                  : scaffolding.phaseLabelVi}
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {isRemediationMode
                  ? 'Đọc chuẩn 30 lần không Pinyin để mở khóa lại bài thi lên lớp mới.'
                  : isWaveMode
                  ? 'Dò lại câu cũ để biến kiến thức thành phản xạ tự nhiên.'
                  : scaffolding.phaseInstructionVi}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end text-right shrink-0">
            <div className="text-[11px] font-semibold text-[var(--text-muted)]">
              Điểm bản xứ TB
            </div>
            <div className="text-xl font-extrabold text-[var(--jade)]">
              {sentenceProgress?.scoreCount ? `${sentenceProgress.avgNativeScore}%` : '--'}
            </div>
          </div>
        </div>

        {/* Interactive Chinese Sentence (Tap any word for stroke + meaning) */}
        <div className="space-y-1">
          <div className="text-[10px] sm:text-[11px] text-center text-[var(--text-muted)] flex items-center justify-center gap-1">
            <HelpCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            Chạm vào từ chữ Hán bất kỳ để xem cách viết & nghĩa
          </div>

          <InteractiveSentence
            tokens={activeSentence.tokens}
            showPinyin={scaffolding.showPinyin}
            pinyinOpacity={scaffolding.pinyinOpacity}
            wordFeedback={lastResult?.wordFeedback}
            onSelectToken={(tok) => {
              stopListening();
              setInspectedToken(tok);
            }}
          />
        </div>

        {/* Micro-Meaning Verification Checkpoint (every 10 reps after rep 30) */}
        {showMicroFlash && (
          <MicroMeaningFlash
            sentence={activeSentence}
            allSentences={dataset.sentences}
            onVerified={() => setMicroFlashClearedAtRep(completedReps)}
          />
        )}

        {/* Vietnamese Meaning & Grammar Anchor */}
        <div className="p-2.5 sm:p-4 rounded-2xl bg-[var(--bg-subtle)]/80 border border-[var(--border-ink)] space-y-1.5 sm:space-y-2">
          {scaffolding.showFullMeaning || meaningRevealedLate ? (
            <>
              <div className="text-sm sm:text-base font-bold text-[var(--text-ink)] text-center">
                {activeSentence.vietnamese}
              </div>
              {scaffolding.showLiteralHint && activeSentence.literalHint && (
                <div className="hidden sm:block text-xs text-[var(--text-muted)] text-center">
                  Nghĩa từng từ: <em>{activeSentence.literalHint}</em>
                </div>
              )}
            </>
          ) : (
            <div className="text-center space-y-2">
              <div className="text-xs font-semibold text-[var(--text-muted)]">
                Lần 85–100: Đã ẩn nghĩa tiếng Việt để luyện phản xạ hiểu trực tiếp từ chữ Hán!
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setMeaningRevealedLate(true)}
              >
                <Eye className="w-3.5 h-3.5" />
                Hiện nghĩa để đối chiếu
              </Button>
            </div>
          )}

          {grammarPoint && (
            <div className="pt-1.5 sm:pt-2 border-t border-[var(--border-ink)] text-xs">
              <button
                type="button"
                onClick={() => setShowMobileGrammar((v) => !v)}
                className="sm:hidden w-full flex items-center justify-between gap-2 text-left font-semibold cursor-pointer"
              >
                <span className="truncate">
                  <span className="font-bold text-[var(--cinnabar)]">Ngữ pháp: </span>
                  {grammarPoint.title}
                </span>
                {showMobileGrammar ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                )}
              </button>

              <div
                className={`${
                  showMobileGrammar ? 'flex' : 'hidden'
                } sm:flex flex-wrap items-center justify-between gap-1.5 mt-1 sm:mt-0`}
              >
                <div>
                  <span className="hidden sm:inline font-bold text-[var(--cinnabar)]">Ngữ pháp: </span>
                  <span className="hidden sm:inline font-semibold">{grammarPoint.title} </span>
                  <span className="text-[var(--text-muted)]">({grammarPoint.pattern})</span>
                </div>
                {activeSentence.grammarNote && (
                  <span className="text-[var(--text-muted)]">{activeSentence.grammarNote}</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Desktop Inline Controls Bar (positioned ABOVE PronunciationPanel so scores never push Mic down) */}
        <div className="hidden lg:flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="secondary"
              size="md"
              onClick={() => speak(activeSentence.chinese, state.settings.ttsRate)}
            >
              <Volume2 className="w-4 h-4 text-[var(--cinnabar)]" />
              Nghe mẫu
            </Button>
            <Button
              variant="outline"
              size="md"
              onClick={() => speak(activeSentence.chinese, 0.7)}
            >
              Chậm 0.7x
            </Button>
            <Button
              variant="outline"
              size="md"
              onClick={() => {
                stopListening();
                setRecallModalOpen(true);
              }}
            >
              <BookOpenCheck className="w-4 h-4 text-[var(--jade)]" />
              Test thuộc
            </Button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Primary Big Mic */}
            <div className="relative">
              {isListening && (
                <span className="absolute inset-0 rounded-2xl bg-[var(--cinnabar)] animate-pulse-ring pointer-events-none" />
              )}
              <Button
                variant={isListening ? 'danger' : 'primary'}
                size="lg"
                disabled={isAssessing}
                onClick={
                  engineResolution.engine === 'gemini' || capability.speechRecognitionSupported
                    ? toggleListening
                    : handleManualPracticeRep
                }
              >
                {isAssessing ? (
                  <>
                    <RotateCw className="w-5 h-5 animate-spin" />
                    Đang chấm Gemini...
                  </>
                ) : isListening ? (
                  <>
                    <MicOff className="w-5 h-5" />
                    Dừng nghe
                  </>
                ) : engineResolution.engine === 'gemini' ? (
                  <>
                    <Mic className="w-5 h-5" />
                    Đọc & Chấm Gemini
                  </>
                ) : capability.speechRecognitionSupported ? (
                  <>
                    <Mic className="w-5 h-5" />
                    Đọc & Chấm điểm
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    Ghi 1 lượt đọc
                  </>
                )}
              </Button>
            </div>

            {capability.speechRecognitionSupported && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleManualPracticeRep}
                title="Ghi 1 lượt tự đọc (khi không dùng mic)"
              >
                +1 tự đọc
              </Button>
            )}
          </div>
        </div>

        {/* Waveform & Pronunciation Analysis Feedback */}
        {(isListening || isAssessing || lastResult) && (
          <div className="space-y-3">
            {isListening && <WaveformBars bars={volumeBars} active={isListening} />}
            <PronunciationPanel
              result={lastResult}
              interimTranscript={interimTranscript}
              isListening={isListening}
              isAssessing={isAssessing}
              onSpeakWord={(txt, rate) => speak(txt, rate)}
            />
          </div>
        )}

        {failoverNotice && (
          <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-800 dark:text-blue-200">
            {failoverNotice}
          </div>
        )}

        {micError && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
            <span>{micError}</span>
            <Button variant="amber" size="sm" onClick={handleManualPracticeRep}>
              Tự đọc + Ghi 1 lượt
            </Button>
          </div>
        )}

        {/* Next Sentence / Wave Completion / Exam Trigger Footer */}
        <div className="pt-3 border-t border-[var(--border-ink)] flex flex-wrap items-center justify-between gap-3">
          {isRemediationMode ? (
            <div className="text-xs font-semibold text-[var(--text-muted)]">
              Hoàn thành đủ 30 lần đọc chuẩn & sửa hết các lỗi để mở khóa bài thi lên lớp mới.
            </div>
          ) : isWaveMode && activeWaveTask ? (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                {activeWaveTask.requiresRecall && !activeWaveTask.recallCompleted && (
                  <Button
                    variant="amber"
                    size="sm"
                    onClick={() => setRecallModalOpen(true)}
                  >
                    <BookOpenCheck className="w-3.5 h-3.5" />
                    Làm bài dò thuộc lòng
                  </Button>
                )}
                {activeWaveTask.requiresWriting && !activeWaveTask.writingCompleted && (
                  <Button
                    variant="amber"
                    size="sm"
                    onClick={() => setWaveWritingOpen(true)}
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    Kiểm tra bút thuận từ khóa
                  </Button>
                )}
              </div>

              <Button
                variant="jade"
                size="md"
                disabled={!waveTaskDone}
                onClick={handleAdvanceWave}
              >
                {waveTaskDone ? (
                  <>
                    Hoàn tất dò bài • Tiếp tục
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    Đọc {activeWaveTask.completedReps}/{activeWaveTask.requiredReps} & hoàn tất test
                  </>
                )}
              </Button>
            </div>
          ) : (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[var(--text-muted)]">
                {canGoNextNormal ? (
                  <span className="text-[var(--jade)] font-bold">
                    Đã hoàn thành 100/100 lượt đọc câu này! Sẵn sàng qua câu tiếp theo.
                  </span>
                ) : (
                  <span>
                    Còn <strong>{Math.max(0, LEARNING_RULES.TARGET_REPS - completedReps)}</strong> lần đọc nữa để mở khóa câu tiếp theo.
                  </span>
                )}
              </div>

              {isLastSentenceInLevel && canGoNextNormal ? (
                <Button variant="jade" size="md" onClick={onGoToExam}>
                  <GraduationCap className="w-4 h-4" />
                  Vào Thi Lên Lớp HSK {dataset.level}
                </Button>
              ) : (
                <Button
                  variant={canGoNextNormal ? 'jade' : 'secondary'}
                  size="md"
                  disabled={!canGoNextNormal}
                  onClick={handleAdvanceNormal}
                >
                  {canGoNextNormal ? (
                    <>
                      Qua câu tiếp theo
                      <ArrowRight className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      Khóa đến đủ 100 lần
                    </>
                  )}
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Sticky Mobile Thumb-Zone Action Dock (always visible without scrolling!) */}
      <div
        aria-label="Thanh điều khiển nhanh trên điện thoại"
        className="lg:hidden fixed inset-x-0 z-20 bottom-[calc(56px+max(0.75rem,env(safe-area-inset-bottom)))] bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-ink)] shadow-[0_-4px_16px_rgba(28,25,23,0.08)] px-3 py-2"
      >
        {(isListening || isAssessing || lastResult) && (
          <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-[var(--border-ink)] text-[11px]">
            {isAssessing ? (
              <span className="font-bold text-blue-600 dark:text-blue-400 animate-pulse">
                Đang chấm bằng Gemini AI...
              </span>
            ) : isListening ? (
              <span className="font-bold text-[var(--cinnabar)] truncate">
                {interimTranscript ? `Đang nghe: ${interimTranscript}` : 'Đang nghe giọng đọc...'}
              </span>
            ) : lastResult ? (
              <span className="font-bold truncate">
                Kết quả vừa đọc:{' '}
                <span
                  className={
                    lastResult.nativeScore >= 85
                      ? 'text-[var(--jade)]'
                      : lastResult.nativeScore >= 65
                      ? 'text-amber-600'
                      : 'text-red-600'
                  }
                >
                  {lastResult.nativeScore}% bản xứ
                </span>
                {lastResult.wrongWords.length > 0
                  ? ` • ${lastResult.wrongWords.length} từ cần sửa`
                  : ' • Chuẩn!'}
              </span>
            ) : null}

            <span className="font-extrabold text-[var(--text-muted)] shrink-0">
              {completedReps}/{targetReps}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => speak(activeSentence.chinese, state.settings.ttsRate)}
              aria-label="Nghe mẫu"
              className="flex flex-col items-center justify-center px-2.5 py-1.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-ink)] text-[10px] font-bold cursor-pointer active:scale-95"
            >
              <Volume2 className="w-4 h-4 text-[var(--cinnabar)]" />
              <span>Nghe</span>
            </button>
            <button
              type="button"
              onClick={() => speak(activeSentence.chinese, 0.7)}
              aria-label="Nghe chậm 0.7x"
              className="px-2 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-ink)] text-[11px] font-bold cursor-pointer active:scale-95"
            >
              0.7x
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center gap-1.5 min-w-0">
            {canGoNextNormal ? (
              <Button
                variant="jade"
                size="md"
                fullWidth
                onClick={isLastSentenceInLevel ? onGoToExam : handleAdvanceNormal}
              >
                {isLastSentenceInLevel ? (
                  <>
                    <GraduationCap className="w-4 h-4" />
                    Thi HSK {dataset.level}
                  </>
                ) : (
                  <>
                    Qua câu tiếp
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </Button>
            ) : isWaveMode && waveTaskDone ? (
              <Button variant="jade" size="md" fullWidth onClick={handleAdvanceWave}>
                Tiếp tục
                <ArrowRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                variant={isListening ? 'danger' : 'primary'}
                size="md"
                fullWidth
                disabled={isAssessing}
                onClick={
                  engineResolution.engine === 'gemini' || capability.speechRecognitionSupported
                    ? toggleListening
                    : handleManualPracticeRep
                }
              >
                {isAssessing ? (
                  <>
                    <RotateCw className="w-4 h-4 animate-spin" />
                    Đang chấm...
                  </>
                ) : isListening ? (
                  <>
                    <MicOff className="w-4 h-4" />
                    Dừng nghe
                  </>
                ) : engineResolution.engine === 'gemini' ? (
                  <>
                    <Mic className="w-4 h-4" />
                    Đọc (Gemini)
                  </>
                ) : capability.speechRecognitionSupported ? (
                  <>
                    <Mic className="w-4 h-4" />
                    Đọc & Chấm
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Ghi +1
                  </>
                )}
              </Button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                stopListening();
                setRecallModalOpen(true);
              }}
              aria-label="Test thuộc lòng"
              className="flex flex-col items-center justify-center px-2.5 py-1.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-ink)] text-[10px] font-bold cursor-pointer active:scale-95"
            >
              <BookOpenCheck className="w-4 h-4 text-[var(--jade)]" />
              <span>Test</span>
            </button>
            {capability.speechRecognitionSupported && (
              <button
                type="button"
                onClick={handleManualPracticeRep}
                aria-label="Ghi 1 lượt tự đọc"
                className="px-2 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-muted)] text-[11px] font-bold cursor-pointer active:scale-95"
              >
                +1
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Keyboard shortcut hint (desktop only) */}
      <div className="hidden lg:flex items-center justify-center gap-4 text-[11px] text-[var(--text-muted)]">
        <span>
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-ink)]">Space</kbd> Bật/Tắt Mic
        </span>
        <span>
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-ink)]">R</kbd> Nghe mẫu
        </span>
        <span>
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-ink)]">S</kbd> Nghe chậm 0.7x
        </span>
        <span>
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-ink)]">T</kbd> Test thuộc lòng
        </span>
      </div>

      {/* Word Inspector + Stroke Order Modal */}
      <WordInspectorModal
        open={Boolean(inspectedToken)}
        onClose={() => setInspectedToken(null)}
        token={inspectedToken}
        vocabItem={inspectedVocab}
        isNoPinyinStage={!scaffolding.showPinyin}
        onSpeakWord={(txt, rate) => speak(txt, rate)}
        onLogPostNoPinyinLookup={() =>
          dispatch({
            type: 'LOG_WORD_LOOKUP',
            level: dataset.level,
            sentenceId: activeSentence.id,
            sentenceIndex: activeSentence.index,
          })
        }
      />

      {/* Recall Test Modal */}
      <RecallTestModal
        open={recallModalOpen}
        onClose={() => setRecallModalOpen(false)}
        sentence={activeSentence}
        allSentences={dataset.sentences}
        onSpeak={(txt, rate) => speak(txt, rate)}
        onResult={(passed) => {
          if (isWaveMode && activeWaveTask) {
            dispatch({
              type: 'COMPLETE_WAVE_RECALL',
              level: dataset.level,
              sentenceId: activeWaveTask.sentenceId,
              passed,
            });
          } else {
            dispatch({
              type: 'COMPLETE_RECALL_TEST',
              level: dataset.level,
              sentenceId: activeSentence.id,
              passed,
            });
          }
        }}
      />

      {/* Remediation Writing Modal */}
      <ModalSheet
        open={remediationWritingOpen && Boolean(activeRemediation?.targetChar)}
        onClose={() => setRemediationWritingOpen(false)}
        title={`Vá lỗ hổng chữ Hán: ${activeRemediation?.targetChar || ''}`}
        subtitle="Viết đúng thứ tự nét để hoàn tất phần sửa lỗi mặt chữ"
        maxWidthClass="sm:max-w-md"
      >
        {activeRemediation?.targetChar && (
          <div className="space-y-3 text-center">
            <HanziStrokeCanvas
              word={activeRemediation.targetChar}
              size={220}
              initialMode="quiz"
              onQuizComplete={() => {
                dispatch({
                  type: 'COMPLETE_REMEDIATION_WRITING',
                  level: dataset.level,
                  sentenceId: activeRemediation.sentenceId,
                });
                setRemediationWritingOpen(false);
              }}
            />
            <div className="flex justify-center pt-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  dispatch({
                    type: 'COMPLETE_REMEDIATION_WRITING',
                    level: dataset.level,
                    sentenceId: activeRemediation.sentenceId,
                  });
                  setRemediationWritingOpen(false);
                }}
              >
                <RotateCw className="w-3.5 h-3.5" />
                Xác nhận đã luyện xong nét chữ
              </Button>
            </div>
          </div>
        )}
      </ModalSheet>

      {/* Wave Writing Quiz Modal */}
      <ModalSheet
        open={waveWritingOpen}
        onClose={() => setWaveWritingOpen(false)}
        title="Kiểm tra bút thuận từ khóa (Sóng 6)"
        subtitle={`Viết chữ "${activeSentence.tokens.find((t) => !t.isPunctuation && t.isTargetWord)?.text || activeSentence.chinese[0]}"`}
        maxWidthClass="sm:max-w-md"
      >
        <div className="space-y-3 text-center">
          <HanziStrokeCanvas
            word={
              activeSentence.tokens.find((t) => !t.isPunctuation && t.isTargetWord)?.text?.[0] ||
              activeSentence.chinese[0]
            }
            size={220}
            initialMode="quiz"
            onQuizComplete={() => {
              if (activeWaveTask) {
                dispatch({
                  type: 'COMPLETE_WAVE_WRITING',
                  level: dataset.level,
                  sentenceId: activeWaveTask.sentenceId,
                });
              }
              setWaveWritingOpen(false);
            }}
          />
        </div>
      </ModalSheet>
    </div>
  );
};
