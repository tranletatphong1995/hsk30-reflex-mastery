import type { AzureSpeechResponse } from './azurePronunciationMapper';

export interface AzureServerStatus {
  serverConfigured: boolean;
  region: string | null;
}

let cachedStatus: AzureServerStatus | null = null;

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function checkAzureServerStatus(forceRefresh = false): Promise<AzureServerStatus> {
  if (cachedStatus && !forceRefresh) return cachedStatus;
  try {
    const res = await fetch('/api/pronunciation-assess', { method: 'GET' });
    if (!res.ok) return { serverConfigured: false, region: null };
    const data = (await res.json()) as { serverConfigured?: boolean; region?: string | null };
    cachedStatus = {
      serverConfigured: Boolean(data.serverConfigured),
      region: data.region || null,
    };
    return cachedStatus;
  } catch {
    return { serverConfigured: false, region: null };
  }
}

export type AzureAssessOutcome =
  | { status: 'ok'; azureData: AzureSpeechResponse; billedSeconds: number }
  | { status: 'quota_exceeded'; messageVi: string }
  | { status: 'invalid_credentials'; messageVi: string }
  | { status: 'error'; messageVi: string };

export async function assessWithAzure(params: {
  wavBuffer: ArrayBuffer;
  referenceText: string;
  customKey?: string;
  customRegion?: string;
}): Promise<AzureAssessOutcome> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'audio/wav',
      'x-reference-text-b64': utf8ToBase64(params.referenceText),
    };

    if (params.customKey?.trim() && params.customRegion?.trim()) {
      headers['x-azure-speech-key'] = params.customKey.trim();
      headers['x-azure-speech-region'] = params.customRegion.trim().toLowerCase();
    }

    const res = await fetch('/api/pronunciation-assess', {
      method: 'POST',
      headers,
      body: params.wavBuffer,
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      code?: string;
      messageVi?: string;
      azureData?: AzureSpeechResponse;
      billedSeconds?: number;
    };

    if (res.status === 429 || data.code === 'QUOTA_EXCEEDED') {
      return {
        status: 'quota_exceeded',
        messageVi: data.messageVi || 'Đã hết hạn mức Azure 5 giờ/tháng.',
      };
    }

    if (res.status === 401 || data.code === 'INVALID_CREDENTIALS') {
      return {
        status: 'invalid_credentials',
        messageVi: data.messageVi || 'Azure Key hoặc Region không đúng.',
      };
    }

    if (!res.ok || !data.ok || !data.azureData) {
      return {
        status: 'error',
        messageVi: data.messageVi || 'Không thể kết nối máy chủ chấm phát âm Azure.',
      };
    }

    return {
      status: 'ok',
      azureData: data.azureData,
      billedSeconds: data.billedSeconds || 1,
    };
  } catch {
    return {
      status: 'error',
      messageVi: 'Lỗi mạng khi gửi âm thanh tới Azure.',
    };
  }
}
