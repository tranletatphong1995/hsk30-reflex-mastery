import { useCallback, useEffect, useRef, useState } from 'react';
import type { PronunciationResult, SentenceToken, SpeechCapability } from '../types';
import {
  AudioMeter,
  detectSpeechCapability,
  evaluatePronunciation,
  stopSpeaking,
  WebSpeechRecognizer,
} from '../modules/speech';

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
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [volumeBars, setVolumeBars] = useState<number[]>(new Array(12).fill(0.15));
  const [lastResult, setLastResult] = useState<PronunciationResult | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [capability] = useState<SpeechCapability>(() => detectSpeechCapability());

  const recognizerRef = useRef<WebSpeechRecognizer | null>(null);
  const meterRef = useRef<AudioMeter | null>(null);
  const autoLoopTimerRef = useRef<number | null>(null);
  const activeSessionRef = useRef(false);
  const latestOptionsRef = useRef({ targetChinese, tokens, autoLoop, isTtsSpeaking, onEvaluated });

  latestOptionsRef.current = { targetChinese, tokens, autoLoop, isTtsSpeaking, onEvaluated };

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
    setIsListening(false);
    setInterimTranscript('');
    setVolumeBars(new Array(12).fill(0.15));
  }, [clearAutoTimer]);

  const startOnce = useCallback(async () => {
    const opts = latestOptionsRef.current;
    if (opts.isTtsSpeaking) {
      stopSpeaking();
    }

    clearAutoTimer();
    setMicError(null);
    setInterimTranscript('');

    if (!recognizerRef.current) recognizerRef.current = new WebSpeechRecognizer();
    if (!meterRef.current) meterRef.current = new AudioMeter();

    if (!capability.speechRecognitionSupported) {
      setMicError(
        'Trình duyệt này chưa hỗ trợ SpeechRecognition zh-CN. Hãy dùng Chrome/Edge/Safari mới nhất hoặc bấm nút "Tự đọc + Ghi 1 lượt".'
      );
      return;
    }

    activeSessionRef.current = true;
    await meterRef.current.start((bars) => setVolumeBars(bars));

    const started = recognizerRef.current.start({
      onStart: () => {
        setIsListening(true);
      },
      onInterim: (text) => {
        setInterimTranscript(text);
      },
      onFinal: (alts) => {
        const metrics = meterRef.current?.stop();
        setIsListening(false);
        setInterimTranscript('');
        setVolumeBars(new Array(12).fill(0.15));

        const cur = latestOptionsRef.current;
        const result = evaluatePronunciation(cur.targetChinese, cur.tokens, alts, metrics);
        setLastResult(result);
        cur.onEvaluated(result);

        if (activeSessionRef.current && cur.autoLoop && !cur.isTtsSpeaking) {
          autoLoopTimerRef.current = window.setTimeout(() => {
            if (activeSessionRef.current && !latestOptionsRef.current.isTtsSpeaking) {
              startOnce();
            }
          }, 550);
        } else {
          activeSessionRef.current = false;
        }
      },
      onError: (code, messageVi) => {
        meterRef.current?.stop();
        setIsListening(false);
        setInterimTranscript('');
        setVolumeBars(new Array(12).fill(0.15));

        if (code === 'no-speech' && activeSessionRef.current && latestOptionsRef.current.autoLoop) {
          autoLoopTimerRef.current = window.setTimeout(() => {
            if (activeSessionRef.current && !latestOptionsRef.current.isTtsSpeaking) {
              startOnce();
            }
          }, 600);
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
  }, [capability.speechRecognitionSupported, clearAutoTimer]);

  const toggleListening = useCallback(() => {
    if (isListening || activeSessionRef.current) {
      stopListening();
    } else {
      startOnce();
    }
  }, [isListening, startOnce, stopListening]);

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
    interimTranscript,
    volumeBars,
    lastResult,
    setLastResult,
    micError,
    setMicError,
    capability,
    startListening: startOnce,
    stopListening,
    toggleListening,
  };
}
