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

export interface AzurePhonemeItem {
  Phoneme: string;
  PronunciationAssessment?: {
    AccuracyScore?: number;
  };
}

export interface AzureWordItem {
  Word: string;
  PronunciationAssessment?: {
    AccuracyScore?: number;
    ErrorType?: 'None' | 'Omission' | 'Insertion' | 'Mispronunciation' | string;
  };
  Phonemes?: AzurePhonemeItem[];
}

export interface AzureNBestItem {
  Confidence?: number;
  Display?: string;
  Lexical?: string;
  PronunciationAssessment?: {
    PronScore?: number;
    AccuracyScore?: number;
    FluencyScore?: number;
    CompletenessScore?: number;
  };
  Words?: AzureWordItem[];
}

export interface AzureSpeechResponse {
  RecognitionStatus?: string;
  DisplayText?: string;
  NBest?: AzureNBestItem[];
}

function parsePhonemeDetail(p: AzurePhonemeItem): PhonemeDetail {
  const raw = (p.Phoneme || '').trim();
  const toneMatch = /([1-5])$/.exec(raw);
  return {
    phoneme: raw,
    accuracyScore: Math.round(p.PronunciationAssessment?.AccuracyScore ?? 0),
    isToneBearing: Boolean(toneMatch),
    toneDigit: toneMatch ? Number(toneMatch[1]) : undefined,
  };
}

function classifyAzureWord(word: AzureWordItem): {
  status: PhonemeStatus;
  score: number;
  tipVi?: string;
  phonemes: PhonemeDetail[];
} {
  const errType = word.PronunciationAssessment?.ErrorType || 'None';
  const score = Math.round(word.PronunciationAssessment?.AccuracyScore ?? 0);
  const phonemes = (word.Phonemes || []).map(parsePhonemeDetail);

  if (errType === 'Omission') {
    return {
      status: 'missing',
      score: 0,
      tipVi: `Azure phát hiện bạn đọc sót từ "${word.Word}".`,
      phonemes,
    };
  }

  // Strict thresholds: >= 85 and ErrorType === 'None' is truly native-accurate
  if (errType === 'None' && score >= 85) {
    return { status: 'correct', score, phonemes };
  }

  // Inspect weakest phoneme to tell learner whether tone or initial/final caused deduction
  const weakest = phonemes.reduce<PhonemeDetail | null>(
    (min, cur) => (!min || cur.accuracyScore < min.accuracyScore ? cur : min),
    null
  );

  if (weakest && weakest.isToneBearing && weakest.accuracyScore < 82) {
    return {
      status: score < 60 ? 'wrong' : 'tone_error',
      score,
      tipVi: `Azure chấm ${score}/100 ở "${word.Word}": Thanh điệu/vần "${weakest.phoneme}" yếu (${weakest.accuracyScore}/100) — cần giữ đúng đường nét thanh ${weakest.toneDigit}.`,
      phonemes,
    };
  }

  if (score >= 72) {
    return {
      status: 'near_phonetic',
      score,
      tipVi: weakest
        ? `Azure chấm ${score}/100 ở "${word.Word}": Âm "${weakest.phoneme}" chưa thật sắc (${weakest.accuracyScore}/100).`
        : `Azure chấm ${score}/100 ở "${word.Word}": Phát âm gần chuẩn, cần rõ nét hơn.`,
      phonemes,
    };
  }

  return {
    status: 'wrong',
    score,
    tipVi: weakest
      ? `Azure chấm ${score}/100 ở "${word.Word}": Sai âm/thanh tại "${weakest.phoneme}" (${weakest.accuracyScore}/100).`
      : `Azure chấm ${score}/100 ở "${word.Word}": Phát âm chưa chuẩn.`,
    phonemes,
  };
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

/**
 * Strictly maps Azure AI Speech (SAPI Phoneme) JSON to our unified PronunciationResult.
 */
export function mapAzureToPronunciationResult(
  azureData: AzureSpeechResponse,
  tokens: SentenceToken[]
): PronunciationResult {
  const best = azureData?.NBest?.[0];
  if (!best || azureData.RecognitionStatus === 'NoMatch') {
    return {
      nativeScore: 0,
      syllableScore: 0,
      toneScore: 0,
      fluencyScore: 0,
      asrConfidence: 0,
      completenessScore: 0,
      engineUsed: 'azure',
      transcript: azureData?.DisplayText || '',
      isPassable: false,
      summaryVi: 'Azure chưa nhận diện được câu nói rõ ràng. Hãy đọc to và rõ hơn.',
      wordFeedback: [],
      characterFeedback: [],
      wrongWords: [],
      timestamp: Date.now(),
    };
  }

  const pa = best.PronunciationAssessment || {};
  const accuracyScore = Math.round(pa.AccuracyScore ?? 0);
  const fluencyScore = Math.round(pa.FluencyScore ?? 0);
  const completenessScore = Math.round(pa.CompletenessScore ?? 0);
  const pronScore = Math.round(pa.PronScore ?? accuracyScore);

  const azureWords = (best.Words || []).filter(
    (w) => w.PronunciationAssessment?.ErrorType !== 'Insertion'
  );

  // Build per-character score stream from Azure Words
  const charFeedback: CharacterPronunciationFeedback[] = [];
  const phonemesByCharIndex: PhonemeDetail[][] = [];

  for (const w of azureWords) {
    const cleanW = stripPunctuation(w.Word);
    const classified = classifyAzureWord(w);
    const chars = [...cleanW];
    chars.forEach((ch, cIdx) => {
      const idx = charFeedback.length;
      charFeedback.push({
        index: idx,
        targetChar: ch,
        spokenChar: classified.status === 'missing' ? '' : ch,
        targetPinyin: w.Word,
        spokenPinyin: classified.phonemes.map((p) => p.phoneme).join(' '),
        targetTone: 0,
        spokenTone: 0,
        acceptedTones: [],
        status: classified.status,
        score: classified.score,
        tipVi: classified.tipVi,
      });
      phonemesByCharIndex.push(cIdx === 0 ? classified.phonemes : []);
    });
  }

  // Compute strict Tone Score across all tone-bearing SAPI phonemes
  const allTonePhonemes = phonemesByCharIndex.flatMap((list) =>
    list.filter((p) => p.isToneBearing)
  );
  const toneScore =
    allTonePhonemes.length > 0
      ? Math.round(
          allTonePhonemes.reduce((s, p) => s + p.accuracyScore, 0) / allTonePhonemes.length
        )
      : accuracyScore;

  // Map back onto segmented sentence.tokens
  const wordFeedback: WordPronunciationFeedback[] = [];
  let cursor = 0;

  tokens.forEach((token, tokenIndex) => {
    if (token.isPunctuation) return;
    const len = stripPunctuation(token.text).length;
    const sliceChars = charFeedback.slice(cursor, cursor + len);
    const slicePhonemes = phonemesByCharIndex.slice(cursor, cursor + len);
    cursor += len;
    if (sliceChars.length === 0) return;

    const status = worstStatus(sliceChars.map((c) => c.status));
    const avgScore = Math.round(
      sliceChars.reduce((sum, c) => sum + c.score, 0) / sliceChars.length
    );
    const mergedPhonemes = slicePhonemes.flat();
    const firstTip = sliceChars.find((c) => c.tipVi)?.tipVi;

    wordFeedback.push({
      tokenIndex,
      token,
      status,
      score: avgScore,
      spokenPinyin: mergedPhonemes.map((p) => p.phoneme).join(' '),
      tipVi: firstTip,
      characters: sliceChars,
      phonemes: mergedPhonemes,
    });
  });

  const wrongWords = wordFeedback.filter((w) => w.status !== 'correct');
  const nativeScore = Math.max(
    0,
    Math.min(100, Math.round(pronScore * 0.5 + accuracyScore * 0.3 + toneScore * 0.2))
  );
  const isPassable = nativeScore >= LEARNING_RULES.MIN_PASSABLE_NATIVE_SCORE;

  let summaryVi = '';
  if (nativeScore >= 90 && wrongWords.length === 0) {
    summaryVi = `Azure chấm ${nativeScore}% chuẩn bản xứ! Từng âm vị và thanh điệu đều rất chính xác.`;
  } else if (nativeScore >= 78) {
    summaryVi =
      wrongWords.length > 0
        ? `Azure chấm ${nativeScore}%. Hãy chỉnh ${wrongWords.length} từ có âm vị/thanh điệu dưới 85 điểm.`
        : `Azure chấm ${nativeScore}% — Khá chuẩn, giữ nhịp trôi chảy nhé!`;
  } else {
    summaryVi = `Azure (chấm khắt khe) đánh giá ${nativeScore}%. Cần luyện lại ${wrongWords.length} từ bị đánh dấu vàng/đỏ và nghe chậm từng từ.`;
  }

  return {
    nativeScore,
    syllableScore: accuracyScore,
    toneScore,
    fluencyScore,
    asrConfidence: Math.round((best.Confidence ?? 0.9) * 100),
    completenessScore,
    engineUsed: 'azure',
    transcript: best.Display || azureData.DisplayText || '',
    isPassable,
    summaryVi,
    wordFeedback,
    characterFeedback: charFeedback,
    wrongWords,
    timestamp: Date.now(),
  };
}
