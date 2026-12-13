import type {
  CharacterPronunciationFeedback,
  PhonemeDetail,
  PhonemeStatus,
  PronunciationResult,
  SentenceToken,
  WordPronunciationFeedback,
} from '../../types';
import { LEARNING_RULES } from '../../config/appConfig';
import { stripPunctuation } from './toneSandhi';

export interface GeminiCharEvaluation {
  char?: string;
  expectedPinyin?: string;
  heardPinyin?: string;
  status?: PhonemeStatus | string;
  score?: number;
  tipVi?: string;
}

export interface GeminiPronunciationPayload {
  heardTranscript?: string;
  nativeScore?: number;
  syllableScore?: number;
  toneScore?: number;
  fluencyScore?: number;
  summaryVi?: string;
  charEvaluations?: GeminiCharEvaluation[];
}

const VALID_STATUSES = new Set<PhonemeStatus>([
  'correct',
  'tone_error',
  'near_phonetic',
  'wrong',
  'missing',
]);

function normalizeStatus(rawStatus: string | undefined, score: number): PhonemeStatus {
  if (rawStatus && VALID_STATUSES.has(rawStatus as PhonemeStatus)) {
    // Enforce strictness: if marked correct by LLM but score < 82, downgrade cleanly
    if (rawStatus === 'correct' && score < 82) {
      return score >= 70 ? 'tone_error' : 'wrong';
    }
    return rawStatus as PhonemeStatus;
  }
  if (score >= 85) return 'correct';
  if (score >= 70) return 'tone_error';
  if (score > 0) return 'wrong';
  return 'missing';
}

function worstStatus(statuses: PhonemeStatus[]): PhonemeStatus {
  const rank: Record<PhonemeStatus, number> = {
    correct: 0,
    tone_error: 1,
    near_phonetic: 2,
    wrong: 3,
    missing: 4,
  };
  return statuses.reduce((acc, s) => (rank[s] > rank[acc] ? s : acc), 'correct' as PhonemeStatus);
}

function clampPct(n: unknown, fallback = 0): number {
  const num = typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

/**
 * Maps Gemini 2.5 Flash structured audio evaluation onto PronunciationResult
 * and aligns character-level diagnostics onto sentence tokens.
 */
export function mapGeminiToPronunciationResult(
  payload: GeminiPronunciationPayload,
  targetChinese: string,
  tokens: SentenceToken[]
): PronunciationResult {
  const cleanChars = [...stripPunctuation(targetChinese)];
  const rawEvals = Array.isArray(payload?.charEvaluations) ? payload.charEvaluations : [];

  const charFeedback: CharacterPronunciationFeedback[] = cleanChars.map((ch, idx) => {
    const item = rawEvals[idx] || rawEvals.find((e) => e.char === ch);
    const score = clampPct(item?.score, payload.nativeScore ?? 0);
    const status = normalizeStatus(item?.status, score);

    return {
      index: idx,
      targetChar: ch,
      spokenChar: status === 'missing' ? '' : ch,
      targetPinyin: item?.expectedPinyin || ch,
      spokenPinyin: item?.heardPinyin || (status === 'missing' ? '(bỏ sót)' : item?.expectedPinyin || ''),
      targetTone: 0,
      spokenTone: 0,
      acceptedTones: [],
      status,
      score,
      tipVi:
        status !== 'correct'
          ? item?.tipVi ||
            `Gemini chấm ${score}/100 ở "${ch}": nghe như "${item?.heardPinyin || '?'}", chuẩn "${item?.expectedPinyin || ch}".`
          : undefined,
    };
  });

  // Align onto segmented sentence tokens
  const wordFeedback: WordPronunciationFeedback[] = [];
  let cursor = 0;

  tokens.forEach((token, tokenIndex) => {
    if (token.isPunctuation) return;
    const len = stripPunctuation(token.text).length;
    const slice = charFeedback.slice(cursor, cursor + len);
    cursor += len;
    if (slice.length === 0) return;

    const status = worstStatus(slice.map((c) => c.status));
    const avgScore = Math.round(slice.reduce((s, c) => s + c.score, 0) / slice.length);
    const firstTip = slice.find((c) => c.tipVi)?.tipVi;

    const phonemes: PhonemeDetail[] = slice.map((c) => ({
      phoneme: c.spokenPinyin && c.spokenPinyin !== c.targetPinyin
        ? `${c.targetChar}:${c.spokenPinyin}→${c.targetPinyin}`
        : `${c.targetChar}(${c.targetPinyin})`,
      accuracyScore: c.score,
      isToneBearing: c.status === 'tone_error',
    }));

    wordFeedback.push({
      tokenIndex,
      token,
      status,
      score: avgScore,
      spokenPinyin: slice.map((c) => c.spokenPinyin).join(' '),
      tipVi: firstTip,
      characters: slice,
      phonemes,
    });
  });

  const wrongWords = wordFeedback.filter((w) => w.status !== 'correct');
  const nativeScore = clampPct(payload?.nativeScore, 0);
  const syllableScore = clampPct(payload?.syllableScore, nativeScore);
  const toneScore = clampPct(payload?.toneScore, nativeScore);
  const fluencyScore = clampPct(payload?.fluencyScore, nativeScore);
  const isPassable = nativeScore >= LEARNING_RULES.MIN_PASSABLE_NATIVE_SCORE;

  const summaryVi =
    (payload?.summaryVi || '').trim() ||
    (wrongWords.length === 0 && nativeScore >= 85
      ? `Gemini AI chấm ${nativeScore}% chuẩn bản xứ! Thanh điệu và âm tiết rất rõ.`
      : `Gemini AI (chấm khắt khe) đánh giá ${nativeScore}%. Hãy sửa ${wrongWords.length} từ đánh dấu vàng/đỏ.`);

  return {
    nativeScore,
    syllableScore,
    toneScore,
    fluencyScore,
    asrConfidence: nativeScore,
    engineUsed: 'gemini',
    transcript: (payload?.heardTranscript || '').trim(),
    isPassable,
    summaryVi,
    wordFeedback,
    characterFeedback: charFeedback,
    wrongWords,
    timestamp: Date.now(),
  };
}
