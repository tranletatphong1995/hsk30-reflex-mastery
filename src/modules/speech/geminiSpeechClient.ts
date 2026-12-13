import type { GeminiModelId } from '../../types';
import type { GeminiPronunciationPayload } from './geminiPronunciationMapper';

export interface GeminiServerStatus {
  serverConfigured: boolean;
  defaultModel: GeminiModelId;
}

let cachedStatus: GeminiServerStatus | null = null;

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function checkGeminiServerStatus(forceRefresh = false): Promise<GeminiServerStatus> {
  if (cachedStatus && !forceRefresh) return cachedStatus;
  try {
    const res = await fetch('/api/pronunciation-assess', { method: 'GET' });
    if (!res.ok) return { serverConfigured: false, defaultModel: 'gemini-2.5-flash' };
    const data = (await res.json()) as {
      serverConfigured?: boolean;
      defaultModel?: GeminiModelId;
    };
    cachedStatus = {
      serverConfigured: Boolean(data.serverConfigured),
      defaultModel: data.defaultModel || 'gemini-2.5-flash',
    };
    return cachedStatus;
  } catch {
    return { serverConfigured: false, defaultModel: 'gemini-2.5-flash' };
  }
}

export type GeminiAssessOutcome =
  | { status: 'ok'; geminiData: GeminiPronunciationPayload; billedSeconds: number }
  | { status: 'daily_quota_exceeded'; messageVi: string }
  | { status: 'minute_rate_limited'; retryAfterSec: number; messageVi: string }
  | { status: 'invalid_credentials'; messageVi: string }
  | { status: 'error'; messageVi: string };

export async function assessWithGemini(params: {
  wavBuffer: ArrayBuffer;
  referenceText: string;
  referencePinyin?: string;
  customKey?: string;
  model?: GeminiModelId;
}): Promise<GeminiAssessOutcome> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'audio/wav',
      'x-reference-text-b64': utf8ToBase64(params.referenceText),
      'x-gemini-model': params.model || 'gemini-2.5-flash',
    };

    if (params.referencePinyin) {
      headers['x-reference-pinyin-b64'] = utf8ToBase64(params.referencePinyin);
    }

    if (params.customKey?.trim()) {
      headers['x-gemini-api-key'] = params.customKey.trim();
    }

    const res = await fetch('/api/pronunciation-assess', {
      method: 'POST',
      headers,
      body: params.wavBuffer,
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      code?: string;
      retryAfterSec?: number;
      messageVi?: string;
      geminiData?: GeminiPronunciationPayload;
      billedSeconds?: number;
    };

    if (res.status === 429 || data.code === 'DAILY_QUOTA_EXCEEDED' || data.code === 'MINUTE_RATE_LIMITED') {
      if (data.code === 'DAILY_QUOTA_EXCEEDED') {
        return {
          status: 'daily_quota_exceeded',
          messageVi: data.messageVi || 'Đã hết hạn mức Gemini miễn phí hôm nay.',
        };
      }
      return {
        status: 'minute_rate_limited',
        retryAfterSec: data.retryAfterSec || 60,
        messageVi: data.messageVi || 'Gemini tạm chạm giới hạn phút.',
      };
    }

    if (res.status === 401 || data.code === 'INVALID_CREDENTIALS') {
      return {
        status: 'invalid_credentials',
        messageVi: data.messageVi || 'Gemini API Key không hợp lệ.',
      };
    }

    if (!res.ok || !data.ok || !data.geminiData) {
      return {
        status: 'error',
        messageVi: data.messageVi || 'Không thể chấm phát âm qua Gemini lúc này.',
      };
    }

    return {
      status: 'ok',
      geminiData: data.geminiData,
      billedSeconds: data.billedSeconds || 1,
    };
  } catch {
    return {
      status: 'error',
      messageVi: 'Lỗi mạng khi gửi âm thanh tới Gemini.',
    };
  }
}
