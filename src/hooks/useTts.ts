import { useCallback, useEffect, useState } from 'react';
import { getChineseVoices, speakChinese, stopSpeaking } from '../modules/speech';

export function useTts(defaultRate = 1.0, preferredVoice = '') {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    const refresh = () => setVoices(getChineseVoices());
    refresh();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = refresh;
    }
    return () => {
      stopSpeaking();
    };
  }, []);

  const speak = useCallback(
    (text: string, customRate?: number) => {
      speakChinese(text, {
        rate: customRate ?? defaultRate,
        voiceName: preferredVoice,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    },
    [defaultRate, preferredVoice]
  );

  const stop = useCallback(() => {
    stopSpeaking();
    setIsSpeaking(false);
  }, []);

  return { isSpeaking, voices, speak, stop };
}
