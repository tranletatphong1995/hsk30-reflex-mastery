import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PronunciationResult, SentenceToken, SpeechCapability } from '../types';
import {
  analyzePitchFromPcm,
  assessWithGemini,
  AudioMeter,
  detectSpeechCapability,
  evaluatePronunciation,
  mapGeminiToPronunciationResult,
  resolveActiveSpeechEngine,
  stopSpeaking,
  WavSpeechRecorder,
  WebSpeechRecognizer,
} from '../modules/speech';
import { useLearningStore } from './useLearningStore';

export interface UsePronunciationOptions {
  targetChinese: string;
  targetPinyin?: string;
  tokens: SentenceToken[];
  autoLoop: boolean;
  isTtsSpeaking: boolean;
  onEvaluated: (result: PronunciationResult) => void;
}

export function usePronunciation({
  targetChinese,
  targetPinyin = '',
  tokens,
  autoLoop,
  isTtsSpeaking,
  onEvaluated,
}: UsePronunciationOptions) {
  const { state, dispatch, geminiServerConfigured } = useLearningStore();

  const [isListening, setIsListening] = useState(false);
  const [isAssessing, setIsAssessing] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [volumeBars, setVolumeBars] = useState<number[]>(new Array(12).fill(0.15));
  const [lastResult, setLastResult] = useState<PronunciationResult | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [failoverNotice, setFailoverNotice] = useState<string | null>(null);
  const [capability] = useState<SpeechCapability>(() => detectSpeechCapability());

  const recognizerRef = useRef<WebSpeechRecognizer | null>(null);
  const meterRef = useRef<AudioMeter | null>(null);
  const wavRecorderRef = useRef<WavSpeechRecorder | null>(null);
  const autoLoopTimerRef = useRef<number | null>(null);
  const activeSessionRef = useRef(false);

  const engineResolution = useMemo(
    () => resolveActiveSpeechEngine(state.geminiQuota, geminiServerConfigured),
    [state.geminiQuota, geminiServerConfigured]
  );

  const latestOptionsRef = useRef({
    targetChinese,
    targetPinyin,
    tokens,
    autoLoop,
    isTtsSpeaking,
    onEvaluated,
    geminiQuota: state.geminiQuota,
    geminiServerConfigured,
  });

  latestOptionsRef.current = {
    targetChinese,
    targetPinyin,
    tokens,
    autoLoop,
    isTtsSpeaking,
    onEvaluated,
    geminiQuota: state.geminiQuota,
    geminiServerConfigured,
  };

  const clearAutoTimer = useCallback(() => {
    if (autoLoopTimerRef.current !== null) {
      window.clearTimeout(autoLoopTimerRef.current);
      autoLoopTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    activeSessionRef.current = false;
    clearAutoTimer();
    recognizerRef.current?.stop();
    meterRef.current?.stop();
    wavRecorderRef.current?.abort();
    setIsListening(false);
    setIsAssessing(false);
    setInterimTranscript('');
    setVolumeBars(new Array(12).fill(0.15));
  }, [clearAutoTimer]);

  const scheduleAutoNext = useCallback((fn: () => void) => {
    const cur = latestOptionsRef.current;
    if (activeSessionRef.current && cur.autoLoop && !cur.isTtsSpeaking) {
      autoLoopTimerRef.current = window.setTimeout(() => {
        if (activeSessionRef.current && !latestOptionsRef.current.isTtsSpeaking) {
          fn();
        }
      }, 650);
    } else {
      activeSessionRef.current = false;
    }
  }, []);

  const startOnce = useCallback(async () => {
    const opts = latestOptionsRef.current;
    if (opts.isTtsSpeaking) {
      stopSpeaking();
    }

    clearAutoTimer();
    setMicError(null);
    setInterimTranscript('');

    dispatch({ type: 'RECONCILE_GEMINI_QUOTA' });
    const resolved = resolveActiveSpeechEngine(opts.geminiQuota, opts.geminiServerConfigured);

    if (resolved.engine === 'gemini') {
      if (!wavRecorderRef.current) wavRecorderRef.current = new WavSpeechRecorder();
      activeSessionRef.current = true;

      const ok = await wavRecorderRef.current.start({
        onStart: () => setIsListening(true),
        onVolume: (bars) => setVolumeBars(bars),
        onComplete: async ({ wavBuffer, durationSeconds, pcmSamples, sampleRate }) => {
          setIsListening(false);
          setVolumeBars(new Array(12).fill(0.15));
          setIsAssessing(true);

          const cur = latestOptionsRef.current;
          const localPitch = analyzePitchFromPcm(pcmSamples, sampleRate, cur.targetChinese);
          const outcome = await assessWithGemini({
            wavBuffer,
            referenceText: cur.targetChinese,
            referencePinyin: cur.targetPinyin,
            customKey: cur.geminiQuota.customKey,
            model: cur.geminiQuota.model,
          });
          setIsAssessing(false);

          if (outcome.status === 'ok') {
            dispatch({
              type: 'RECORD_GEMINI_USAGE',
              audioSeconds: outcome.billedSeconds || durationSeconds,
            });
            const mapped = {
              ...mapGeminiToPronunciationResult(
                outcome.geminiData,
                cur.targetChinese,
                cur.tokens
              ),
              ...(localPitch ? { pitchContour: localPitch } : {}),
            };
            setLastResult(mapped);
            cur.onEvaluated(mapped);
            scheduleAutoNext(startOnce);
            return;
          }

          if (outcome.status === 'daily_quota_exceeded') {
            dispatch({ type: 'MARK_GEMINI_DAILY_EXHAUSTED' });
            setFailoverNotice(
              `Đã dùng hết hạn mức Gemini miễn phí hôm nay — Hệ thống đã tự chuyển sang chế độ Free và sẽ tự quay lại Gemini lúc ${resolved.resetTimeVi} (00:00 giờ PT).`
            );
            activeSessionRef.current = false;
            return;
          }

          if (outcome.status === 'minute_rate_limited') {
            dispatch({
              type: 'MARK_GEMINI_RPM_COOLDOWN',
              retryAfterSec: outcome.retryAfterSec,
            });
            setFailoverNotice(
              `Gemini tạm chạm giới hạn lượt/phút — Tự chuyển sang Free ${outcome.retryAfterSec} giây rồi sẽ tự quay lại Gemini!`
            );
            activeSessionRef.current = false;
            return;
          }

          activeSessionRef.current = false;
          setMicError(outcome.messageVi);
        },
        onError: (msgVi) => {
          setIsListening(false);
          setIsAssessing(false);
          setVolumeBars(new Array(12).fill(0.15));
          activeSessionRef.current = false;
          setMicError(msgVi);
        },
      });

      if (!ok) {
        activeSessionRef.current = false;
      }
      return;
    }

    // Free Web Speech Engine
    if (!recognizerRef.current) recognizerRef.current = new WebSpeechRecognizer();
    if (!meterRef.current) meterRef.current = new AudioMeter();

    if (!capability.speechRecognitionSupported) {
      setMicError(
        'Trình duyệt này chưa hỗ trợ SpeechRecognition zh-CN. Hãy dùng Chrome/Edge/Safari mới nhất, hoặc gắn Gemini API Key miễn phí trong Cài đặt, hoặc bấm "+1 tự đọc".'
      );
      return;
    }

    activeSessionRef.current = true;
    await meterRef.current.start((bars) => setVolumeBars(bars));

    const started = recognizerRef.current.start({
      onStart: () => setIsListening(true),
      onInterim: (text) => setInterimTranscript(text),
      onFinal: (alts) => {
        const metrics = meterRef.current?.stop();
        setIsListening(false);
        setInterimTranscript('');
        setVolumeBars(new Array(12).fill(0.15));

        const cur = latestOptionsRef.current;
        const result: PronunciationResult = {
          ...evaluatePronunciation(cur.targetChinese, cur.tokens, alts, metrics),
          engineUsed: 'free',
        };
        setLastResult(result);
        cur.onEvaluated(result);
        scheduleAutoNext(startOnce);
      },
      onError: (code, messageVi) => {
        meterRef.current?.stop();
        setIsListening(false);
        setInterimTranscript('');
        setVolumeBars(new Array(12).fill(0.15));

        if (code === 'no-speech' && activeSessionRef.current && latestOptionsRef.current.autoLoop) {
          scheduleAutoNext(startOnce);
          return;
        }
        activeSessionRef.current = false;
        if (code !== 'aborted') {
          setMicError(messageVi);
        }
      },
      onEnd: () => {
        meterRef.current?.stop();
        setIsListening(false);
      },
    });

    if (!started) {
      activeSessionRef.current = false;
      meterRef.current?.stop();
    }
  }, [capability.speechRecognitionSupported, clearAutoTimer, dispatch, scheduleAutoNext]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      if (engineResolution.engine === 'gemini') {
        activeSessionRef.current = false;
        clearAutoTimer();
        wavRecorderRef.current?.stop();
      } else {
        stopListening();
      }
    } else if (activeSessionRef.current || isAssessing) {
      stopListening();
    } else {
      startOnce();
    }
  }, [
    isListening,
    isAssessing,
    engineResolution.engine,
    clearAutoTimer,
    startOnce,
    stopListening,
  ]);

  useEffect(() => {
    if (isTtsSpeaking && (isListening || activeSessionRef.current)) {
      stopListening();
    }
  }, [isTtsSpeaking, isListening, stopListening]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [targetChinese, stopListening]);

  return {
    isListening,
    isAssessing,
    interimTranscript,
    volumeBars,
    lastResult,
    setLastResult,
    micError,
    setMicError,
    failoverNotice,
    setFailoverNotice,
    engineResolution,
    capability,
    startListening: startOnce,
    stopListening,
    toggleListening,
  };
}
