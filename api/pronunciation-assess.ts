import { metric } from '@vercel/functions';

const REGION_REGEX = /^[a-z0-9-]{2,32}$/;
const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // 4 MB safety cap

function resolveCredentials(request?: Request): {
  key: string;
  region: string;
  source: 'env' | 'header' | 'none';
} {
  const envKey = (process.env.AZURE_SPEECH_KEY || '').trim();
  const envRegion = (process.env.AZURE_SPEECH_REGION || '').trim().toLowerCase();

  if (envKey && envRegion) {
    return { key: envKey, region: envRegion, source: 'env' };
  }

  if (request) {
    const hdrKey = (request.headers.get('x-azure-speech-key') || '').trim();
    const hdrRegion = (request.headers.get('x-azure-speech-region') || '').trim().toLowerCase();
    if (hdrKey && hdrRegion) {
      return { key: hdrKey, region: hdrRegion, source: 'header' };
    }
  }

  return { key: '', region: '', source: 'none' };
}

export async function GET() {
  const envKey = (process.env.AZURE_SPEECH_KEY || '').trim();
  const envRegion = (process.env.AZURE_SPEECH_REGION || '').trim().toLowerCase();
  const serverConfigured = Boolean(envKey && envRegion && REGION_REGEX.test(envRegion));

  return Response.json({
    ok: true,
    serverConfigured,
    region: serverConfigured ? envRegion : null,
  });
}

export async function POST(request: Request) {
  const startedAt = performance.now();

  try {
    const { key, region } = resolveCredentials(request);
    if (!key || !region) {
      metric('pronunciation.azure_assess', 1, { outcome: 'missing_credentials' });
      return Response.json(
        {
          ok: false,
          code: 'MISSING_CREDENTIALS',
          messageVi: 'Chưa cấu hình Azure Speech Key hoặc Region.',
        },
        { status: 400 }
      );
    }

    if (!REGION_REGEX.test(region)) {
      metric('pronunciation.azure_assess', 1, { outcome: 'invalid_region' });
      return Response.json(
        {
          ok: false,
          code: 'INVALID_REGION',
          messageVi: 'Azure Region không hợp lệ.',
        },
        { status: 400 }
      );
    }

    const refB64 = (request.headers.get('x-reference-text-b64') || '').trim();
    if (!refB64) {
      return Response.json(
        {
          ok: false,
          code: 'MISSING_REFERENCE_TEXT',
          messageVi: 'Thiếu câu mẫu để chấm phát âm.',
        },
        { status: 400 }
      );
    }

    const referenceText = Buffer.from(refB64, 'base64').toString('utf8').trim();
    if (!referenceText) {
      return Response.json(
        {
          ok: false,
          code: 'EMPTY_REFERENCE_TEXT',
          messageVi: 'Câu mẫu trống.',
        },
        { status: 400 }
      );
    }

    const audioBuffer = await request.arrayBuffer();
    if (!audioBuffer || audioBuffer.byteLength < 100) {
      return Response.json(
        {
          ok: false,
          code: 'EMPTY_AUDIO',
          messageVi: 'Chưa ghi nhận được âm thanh đủ dài.',
        },
        { status: 400 }
      );
    }

    if (audioBuffer.byteLength > MAX_AUDIO_BYTES) {
      return Response.json(
        {
          ok: false,
          code: 'AUDIO_TOO_LARGE',
          messageVi: 'Đoạn âm thanh quá dài (tối đa 4 MB).',
        },
        { status: 413 }
      );
    }

    // 16kHz * 16-bit * mono = 32,000 bytes/sec
    const billedSeconds = Math.max(1, Math.ceil(Math.max(0, audioBuffer.byteLength - 44) / 32000));

    const pronConfig = {
      ReferenceText: referenceText,
      GradingSystem: 'HundredMark',
      Granularity: 'Phoneme',
      Dimension: 'Comprehensive',
      PhonemeAlphabet: 'SAPI',
      EnableMiscue: true,
    };
    const pronHeader = Buffer.from(JSON.stringify(pronConfig), 'utf8').toString('base64');

    const endpoint = `https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=zh-CN&format=detailed`;

    const azureRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        Accept: 'application/json',
        'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
        'Pronunciation-Assessment': pronHeader,
      },
      body: audioBuffer,
    });

    if (azureRes.status === 429 || azureRes.status === 403) {
      metric('pronunciation.azure_assess', 1, { outcome: 'quota_exceeded' });
      return Response.json(
        {
          ok: false,
          code: 'QUOTA_EXCEEDED',
          status: azureRes.status,
          messageVi: 'Đã hết hạn mức Azure 5 giờ/tháng hoặc bị giới hạn tần suất.',
        },
        { status: 429 }
      );
    }

    if (azureRes.status === 401) {
      metric('pronunciation.azure_assess', 1, { outcome: 'invalid_credentials' });
      return Response.json(
        {
          ok: false,
          code: 'INVALID_CREDENTIALS',
          messageVi: 'Azure Speech Key hoặc Region không hợp lệ.',
        },
        { status: 401 }
      );
    }

    if (!azureRes.ok) {
      const errText = await azureRes.text().catch(() => '');
      console.error('Azure Speech upstream error:', azureRes.status, errText.slice(0, 300));
      metric('pronunciation.azure_assess', 1, { outcome: 'upstream_error' });
      return Response.json(
        {
          ok: false,
          code: 'AZURE_UPSTREAM_ERROR',
          status: azureRes.status,
          messageVi: `Azure trả về mã lỗi ${azureRes.status}.`,
        },
        { status: 502 }
      );
    }

    const azureData = await azureRes.json();
    metric('pronunciation.azure_assess', 1, { outcome: 'success' });
    metric('pronunciation.audio_seconds', billedSeconds);

    return Response.json({
      ok: true,
      azureData,
      billedSeconds,
    });
  } catch (error) {
    console.error('pronunciation-assess unexpected error:', error);
    metric('pronunciation.azure_assess', 1, { outcome: 'error' });
    return Response.json(
      {
        ok: false,
        code: 'INTERNAL_ERROR',
        messageVi: 'Lỗi máy chủ khi chấm phát âm Azure.',
      },
      { status: 500 }
    );
  } finally {
    metric('pronunciation.azure_duration_ms', Math.round(performance.now() - startedAt));
  }
}
