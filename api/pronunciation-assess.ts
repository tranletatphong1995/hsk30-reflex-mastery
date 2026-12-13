import { metric } from '@vercel/functions';

const ALLOWED_MODELS = new Set(['gemini-2.5-flash', 'gemini-2.5-flash-lite']);
const DEFAULT_MODEL = 'gemini-2.5-flash';
const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // 4 MB safety cap

function resolveGeminiCredentials(request?: Request): {
  key: string;
  source: 'env' | 'header' | 'none';
} {
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  if (envKey) {
    return { key: envKey, source: 'env' };
  }

  if (request) {
    const hdrKey = (request.headers.get('x-gemini-api-key') || '').trim();
    if (hdrKey) {
      return { key: hdrKey, source: 'header' };
    }
  }

  return { key: '', source: 'none' };
}

function buildStrictMandarinPrompt(referenceText: string, referencePinyin: string): string {
  return `Bạn là giám khảo chấm phát âm tiếng Trung phổ thông (zh-CN) CỰC KỲ KHẮT KHE chuẩn người bản xứ Bắc Kinh.
Hãy nghe trực tiếp file âm thanh WAV của học viên đang đọc câu mẫu sau:
- Câu mẫu chữ Hán: "${referenceText}"
${referencePinyin ? `- Pinyin tham chiếu (từ điển): "${referencePinyin}"` : ''}

YÊU CẦU CHẤM ĐIỂM NGHIÊM NGẶT:
1. Nghe thật kỹ sóng âm thực tế, KHÔNG đoán mò theo ngữ cảnh! Nếu học viên nói sai thanh điệu (ví dụ đọc thanh 1 ngang thay vì thanh 3 hạ trầm hoặc thanh 4 dứt khoát), nói ngọng phụ âm người Việt hay mắc (zh/z, ch/c, sh/s, j/q/x, n/l, b/p không bật hơi, d/t, g/k) hoặc nuốt âm cuối (an/ang, en/eng, in/ing), PHẢI trừ điểm thẳng tay!
2. Chấp nhận biến điệu chuẩn tự nhiên của người bản xứ (一 yī -> yí/yì, 不 bù -> bú trước thanh 4, hai thanh 3 liền nhau 3+3 -> 2+3).
3. Nếu âm thanh chỉ có tiếng ồn hoặc im lặng, trả nativeScore = 0 và heardTranscript = "".
4. Trả về ĐÚNG JSON theo cấu trúc sau (không thêm markdown):
{
  "heardTranscript": "chuỗi chữ Hán hoặc phiên âm bạn thực sự nghe thấy từ học viên",
  "nativeScore": 0-100,
  "syllableScore": 0-100,
  "toneScore": 0-100,
  "fluencyScore": 0-100,
  "summaryVi": "1-2 câu nhận xét ngắn gọn bằng tiếng Việt chỉ rõ điểm tốt và lỗi cần sửa",
  "charEvaluations": [
    {
      "char": "từng chữ Hán trong câu mẫu (bỏ dấu câu)",
      "expectedPinyin": "pinyin chuẩn (có xét biến điệu nếu có)",
      "heardPinyin": "pinyin thực tế nghe được từ học viên",
      "status": "correct | tone_error | near_phonetic | wrong | missing",
      "score": 0-100,
      "tipVi": "nếu status != correct, giải thích cụ thể bằng tiếng Việt cách sửa (để trống nếu correct)"
    }
  ]
}
Quy tắc status:
- "correct": score >= 85, âm đầu + vần + thanh điệu chuẩn.
- "tone_error": đúng âm nhưng sai thanh điệu (hoặc thanh điệu yếu dưới 80).
- "near_phonetic": nhầm âm gần giống (zh/z, ch/c, sh/s, bật hơi, an/ang...).
- "wrong": phát âm sai hẳn.
- "missing": học viên đọc thiếu chữ này.`;
}

function isDailyQuotaMessage(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes('perday') ||
    lower.includes('per_day') ||
    lower.includes('daily') ||
    lower.includes('limit: 0') ||
    lower.includes('requestsperday')
  );
}

export async function GET() {
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  return Response.json({
    ok: true,
    serverConfigured: Boolean(envKey),
    defaultModel: DEFAULT_MODEL,
  });
}

export async function POST(request: Request) {
  const startedAt = performance.now();
  const rawModel = (request.headers.get('x-gemini-model') || DEFAULT_MODEL).trim();
  const model = ALLOWED_MODELS.has(rawModel) ? rawModel : DEFAULT_MODEL;

  try {
    const { key } = resolveGeminiCredentials(request);
    if (!key) {
      metric('pronunciation.gemini_assess', 1, { outcome: 'missing_credentials', model });
      return Response.json(
        {
          ok: false,
          code: 'MISSING_CREDENTIALS',
          messageVi: 'Chưa gắn Gemini API Key.',
        },
        { status: 400 }
      );
    }

    const refB64 = (request.headers.get('x-reference-text-b64') || '').trim();
    const pinyinB64 = (request.headers.get('x-reference-pinyin-b64') || '').trim();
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
    const referencePinyin = pinyinB64
      ? Buffer.from(pinyinB64, 'base64').toString('utf8').trim()
      : '';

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
    const audioBase64 = Buffer.from(audioBuffer).toString('base64');

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const geminiRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: buildStrictMandarinPrompt(referenceText, referencePinyin) },
              {
                inline_data: {
                  mime_type: 'audio/wav',
                  data: audioBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    });

    if (geminiRes.status === 429) {
      const errText = await geminiRes.text().catch(() => '');
      const isDaily = isDailyQuotaMessage(errText);
      const outcome = isDaily ? 'daily_quota_exceeded' : 'minute_rate_limited';
      metric('pronunciation.gemini_assess', 1, { outcome, model });

      return Response.json(
        {
          ok: false,
          code: isDaily ? 'DAILY_QUOTA_EXCEEDED' : 'MINUTE_RATE_LIMITED',
          retryAfterSec: 60,
          messageVi: isDaily
            ? 'Đã hết hạn mức Gemini miễn phí trong ngày.'
            : 'Gemini tạm chạm giới hạn số lượt mỗi phút (RPM). Đang tạm chuyển sang Free 60 giây.',
        },
        { status: 429 }
      );
    }

    if (geminiRes.status === 400 || geminiRes.status === 401 || geminiRes.status === 403) {
      const errText = await geminiRes.text().catch(() => '');
      const lower = errText.toLowerCase();
      if (
        geminiRes.status === 401 ||
        geminiRes.status === 403 ||
        lower.includes('api_key') ||
        lower.includes('api key')
      ) {
        metric('pronunciation.gemini_assess', 1, { outcome: 'invalid_credentials', model });
        return Response.json(
          {
            ok: false,
            code: 'INVALID_CREDENTIALS',
            messageVi: 'Gemini API Key không hợp lệ hoặc chưa được bật.',
          },
          { status: 401 }
        );
      }
      console.error('Gemini API bad request:', geminiRes.status, errText.slice(0, 300));
      metric('pronunciation.gemini_assess', 1, { outcome: 'upstream_error', model });
      return Response.json(
        {
          ok: false,
          code: 'GEMINI_UPSTREAM_ERROR',
          messageVi: `Gemini trả về mã lỗi ${geminiRes.status}.`,
        },
        { status: 502 }
      );
    }

    if (!geminiRes.ok) {
      const errText = await geminiRes.text().catch(() => '');
      console.error('Gemini API upstream error:', geminiRes.status, errText.slice(0, 300));
      metric('pronunciation.gemini_assess', 1, { outcome: 'upstream_error', model });
      return Response.json(
        {
          ok: false,
          code: 'GEMINI_UPSTREAM_ERROR',
          messageVi: `Gemini trả về mã lỗi ${geminiRes.status}.`,
        },
        { status: 502 }
      );
    }

    const payload = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const rawJsonText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!rawJsonText.trim()) {
      metric('pronunciation.gemini_assess', 1, { outcome: 'empty_response', model });
      return Response.json(
        {
          ok: false,
          code: 'EMPTY_GEMINI_RESPONSE',
          messageVi: 'Gemini chưa phản hồi kết quả chấm điểm. Thử đọc lại rõ hơn.',
        },
        { status: 502 }
      );
    }

    let geminiData: unknown;
    try {
      const cleaned = rawJsonText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      geminiData = JSON.parse(cleaned);
    } catch {
      console.error('Failed to parse Gemini JSON:', rawJsonText.slice(0, 200));
      metric('pronunciation.gemini_assess', 1, { outcome: 'parse_error', model });
      return Response.json(
        {
          ok: false,
          code: 'PARSE_ERROR',
          messageVi: 'Không đọc được kết quả JSON từ Gemini.',
        },
        { status: 502 }
      );
    }

    metric('pronunciation.gemini_assess', 1, { outcome: 'success', model });
    metric('pronunciation.audio_seconds', billedSeconds, { model });

    return Response.json({
      ok: true,
      geminiData,
      billedSeconds,
      model,
    });
  } catch (error) {
    console.error('pronunciation-assess unexpected error:', error);
    metric('pronunciation.gemini_assess', 1, { outcome: 'error', model });
    return Response.json(
      {
        ok: false,
        code: 'INTERNAL_ERROR',
        messageVi: 'Lỗi máy chủ khi chấm phát âm Gemini.',
      },
      { status: 500 }
    );
  } finally {
    metric('pronunciation.gemini_duration_ms', Math.round(performance.now() - startedAt), {
      model,
    });
  }
}
