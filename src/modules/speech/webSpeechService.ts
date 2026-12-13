import type { AsrAlternative, SpeechCapability } from '../../types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, unknown>;
  const ctor = (win.SpeechRecognition || win.webkitSpeechRecognition) as
    | SpeechRecognitionCtor
    | undefined;
  return ctor || null;
}

export function detectSpeechCapability(): SpeechCapability {
  if (typeof window === 'undefined') {
    return {
      speechRecognitionSupported: false,
      speechSynthesisSupported: false,
      mediaRecorderSupported: false,
      audioContextSupported: false,
      isSecureContext: false,
    };
  }

  const win = window as unknown as Record<string, unknown>;
  return {
    speechRecognitionSupported: Boolean(getSpeechRecognitionCtor()),
    speechSynthesisSupported: 'speechSynthesis' in window,
    mediaRecorderSupported: typeof MediaRecorder !== 'undefined',
    audioContextSupported: Boolean(win.AudioContext || win.webkitAudioContext),
    isSecureContext: Boolean(window.isSecureContext),
  };
}

export interface RecognitionCallbacks {
  onStart?: () => void;
  onInterim?: (transcript: string) => void;
  onFinal: (alternatives: AsrAlternative[]) => void;
  onError: (code: string, messageVi: string) => void;
  onEnd?: () => void;
}

const ERROR_MAP_VI: Record<string, string> = {
  'no-speech': 'Không nghe thấy giọng nói. Hãy nói to và rõ hơn vào micro.',
  'audio-capture': 'Không tìm thấy micro. Vui lòng kiểm tra quyền truy cập micro của thiết bị.',
  'not-allowed': 'Trình duyệt chưa được cấp quyền Micro. Hãy bật quyền Micro trên thanh địa chỉ.',
  network: 'Lỗi kết nối dịch vụ nhận diện giọng nói. Kiểm tra lại mạng Internet.',
  aborted: 'Đã dừng ghi âm.',
};

export class WebSpeechRecognizer {
  private recognition: SpeechRecognitionInstanceLike | null = null;
  private isStopping = false;

  start(callbacks: RecognitionCallbacks): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacks.onError(
        'unsupported',
        'Trình duyệt này chưa hỗ trợ nhận diện giọng nói tự động (khuyên dùng Chrome/Edge/Safari mới nhất). Bạn vẫn có thể dùng chế độ Tự đọc & Chấm nhịp.'
      );
      return false;
    }

    this.stop();
    this.isStopping = false;

    const rec = new Ctor();
    rec.lang = 'zh-CN';
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.continuous = false;

    let finalEmitted = false;

    rec.onstart = () => {
      callbacks.onStart?.();
    };

    rec.onresult = (event) => {
      let interimText = '';
      const finalAlts: AsrAlternative[] = [];

      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          for (let j = 0; j < res.length; j++) {
            const alt = res[j];
            if (alt?.transcript) {
              finalAlts.push({
                transcript: alt.transcript.trim(),
                confidence: typeof alt.confidence === 'number' && alt.confidence > 0 ? alt.confidence : 0.85,
              });
            }
          }
        } else if (res[0]?.transcript) {
          interimText += res[0].transcript;
        }
      }

      if (interimText) {
        callbacks.onInterim?.(interimText.trim());
      }

      if (finalAlts.length > 0 && !finalEmitted) {
        finalEmitted = true;
        callbacks.onFinal(finalAlts);
      }
    };

    rec.onerror = (ev) => {
      if (this.isStopping && ev.error === 'aborted') return;
      const msg = ERROR_MAP_VI[ev.error] || `Lỗi nhận diện giọng nói (${ev.error}).`;
      callbacks.onError(ev.error, msg);
    };

    rec.onend = () => {
      if (!finalEmitted && !this.isStopping) {
        // Ended without final result
      }
      this.recognition = null;
      callbacks.onEnd?.();
    };

    try {
      this.recognition = rec;
      rec.start();
      return true;
    } catch {
      this.recognition = null;
      callbacks.onError('start_failed', 'Không thể khởi động micro lúc này. Thử nhấn lại.');
      return false;
    }
  }

  stop(): void {
    if (this.recognition) {
      this.isStopping = true;
      try {
        this.recognition.abort();
      } catch {
        // ignore abort errors
      }
      this.recognition = null;
    }
  }
}
