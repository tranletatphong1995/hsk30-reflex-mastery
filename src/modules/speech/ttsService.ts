export interface TtsOptions {
  rate?: number;
  voiceName?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export function getChineseVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  return voices.filter(
    (v) =>
      v.lang.toLowerCase().startsWith('zh-cn') ||
      v.lang.toLowerCase().startsWith('zh_cn') ||
      v.lang.toLowerCase().startsWith('cmn') ||
      v.lang.toLowerCase() === 'zh'
  );
}

export function pickBestChineseVoice(preferredName?: string): SpeechSynthesisVoice | null {
  const voices = getChineseVoices();
  if (voices.length === 0) return null;

  if (preferredName) {
    const exact = voices.find((v) => v.name === preferredName);
    if (exact) return exact;
  }

  // Prefer high-quality neural/natural Mandarin voices
  const priorityKeywords = ['Xiaoxiao', 'Yunxi', 'Tingting', 'Ting-Ting', 'Google 普通话', 'Natural', 'Online'];
  for (const kw of priorityKeywords) {
    const found = voices.find((v) => v.name.includes(kw));
    if (found) return found;
  }

  return voices[0];
}

export function speakChinese(text: string, options: TtsOptions = {}): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onError?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = options.rate ?? 1.0;
    utterance.pitch = 1.0;

    const voice = pickBestChineseVoice(options.voiceName);
    if (voice) utterance.voice = voice;

    utterance.onstart = () => options.onStart?.();
    utterance.onend = () => options.onEnd?.();
    utterance.onerror = () => options.onError?.();

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    options.onError?.();
    return false;
  }
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
