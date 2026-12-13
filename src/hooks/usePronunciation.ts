import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PronunciationResult, SentenceToken, SpeechCapability } from '../types';
import {
  assessWithAzure,
  AudioMeter,
  detectSpeechCapability,
  evaluatePronunciation,
  mapAzureToPronunciationResult,
  resolveActiveSpeechEngine,
  stopSpeaking,
  WavSpeechRecorder,
  WebSpeechRecognizer,
} from '../modules/speech';
import { useLearningStore } from './useLearningStore';

export interface UsePronunciationOptions {
  targetChinese: string;
  tokens: SentenceToken[];
  autoLoop: boolean;
  isTtsSpeaking: boolean;
  onEvaluated: (result: PronunciationResult) => void;
}

export function usePronunciation({
  targetChinese,
  tokens,
  autoLoop,
  isTtsSpeaking,
  onEvaluated,
}: UsePronunciationOptions) {
  const { state, dispatch, azureServerConfigured } = useLearningStore();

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
    () => resolveActiveSpeechEngine(state.azureQuota, azureServerConfigured),
    [state.azureQuota, azureServerConfigured]
  );

  const latestOptionsRef = useRef({
    targetChinese,
    tokens,
    autoLoop,
    isTtsSpeaking,
    onEvaluated,
    azureQuota: state.azureQuota,
    azureServerConfigured,
  });

  latestOptionsRef.current = {
    targetChinese,
    tokens,
    autoLoop,
    isTtsSpeaking,
    onEvaluated,
    azureQuota: state.azureQuota,
    azureServerConfigured,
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

    // Always re-evaluate engine resolution dynamically (so reset timestamp triggers Azure automatically!)
    dispatch({ type: 'RECONCILE_AZURE_QUOTA' });
    const resolved = resolveActiveSpeechEngine(opts.azureQuota, opts.azureServerConfigured);

    if (resolved.engine === 'azure') {
      if (!wavRecorderRef.current) wavRecorderRef.current = new WavSpeechRecorder();
      activeSessionRef.current = true;

      const ok = await wavRecorderRef.current.start({
        onStart: () => setIsListening(true),
        onVolume: (bars) => setVolumeBars(bars),
        onComplete: async ({ wavBuffer, durationSeconds }) => {
          setIsListening(false);
          setVolumeBars(new Array(12).fill(0.15));
          setIsAssessing(true);

          const cur = latestOptionsRef.current;
          const outcome = await assessWithAzure({
            wavBuffer,
            referenceText: cur.targetChinese,
            customKey: cur.azureQuota.customKey,
            customRegion: cur.azureQuota.customRegion,
          });
          setIsAssessing(false);

          if (outcome.status === 'ok') {
            dispatch({
              type: 'RECORD_AZURE_USAGE',
              audioSeconds: outcome.billedSeconds || durationSeconds,
            });
            const mapped = mapAzureToPronunciationResult(outcome.azureData, cur.tokens);
            setLastResult(mapped);
            cur.onEvaluated(mapped);
            scheduleAutoNext(startOnce);
            return;
          }

          if (outcome.status === 'quota_exceeded') {
            dispatch({ type: 'MARK_AZURE_EXHAUSTED' });
            setFailoverNotice(
              `Đã dùng hết 5 giờ Azure trong chu kỳ này — Hệ thống đã tự động chuyển sang chế độ Free và sẽ tự quay lại Azure vào ${resolved.resetDateVi}.`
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
        'Trình duyệt này chưa hỗ trợ SpeechRecognition zh-CN. Hãy dùng Chrome/Edge/Safari mới nhất, hoặc gắn Azure Key trong Cài đặt, hoặc bấm "+1 tự đọc".'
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
        const result = {
          ...evaluatePronunciation(cur.targetChinese, cur.tokens, alts, metrics),
          engineUsed: 'free' as const,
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
      // In Azure mode, stopping recording triggers audio decoding & assessment cleanly
      if (engineResolution.engine === 'azure') {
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

  // Stop listening when TTS starts or sentence changes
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
