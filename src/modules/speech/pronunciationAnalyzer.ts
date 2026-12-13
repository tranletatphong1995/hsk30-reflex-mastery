import type {
  AcousticMetrics,
  AsrAlternative,
  CharacterPronunciationFeedback,
  PhonemeStatus,
  PronunciationResult,
  SentenceToken,
  WordPronunciationFeedback,
} from '../../types';
import { LEARNING_RULES } from '../../config/appConfig';
import { analyzeTargetSyllables, stripPunctuation, type SyllableInfo } from './toneSandhi';
import { analyzePitchFromFrames } from './pitchToneAnalyzer';

const CONFUSABLE_INITIAL_PAIRS = new Set([
  'zh|z', 'z|zh',
  'ch|c', 'c|ch',
  'sh|s', 's|sh',
  'zh|j', 'j|zh',
  'ch|q', 'q|ch',
  'sh|x', 'x|sh',
  'j|z', 'z|j',
  'q|c', 'c|q',
  'x|s', 's|x',
  'n|l', 'l|n',
  'b|p', 'p|b',
  'd|t', 't|d',
  'g|k', 'k|g',
  'f|h', 'h|f',
  'r|l', 'l|r',
]);

const CONFUSABLE_FINAL_PAIRS = new Set([
  'an|ang', 'ang|an',
  'en|eng', 'eng|en',
  'in|ing', 'ing|in',
  'ian|iang', 'iang|ian',
  'uan|uang', 'uang|uan',
  'u|v', 'v|u',
  'ü|u', 'u|ü',
  'ui|uei', 'uei|ui',
  'iu|iou', 'iou|iu',
  'un|uen', 'uen|un',
  'ao|ou', 'ou|ao',
  'ei|ai', 'ai|ei',
]);

function isNearPhonetic(t: SyllableInfo, s: SyllableInfo): { near: boolean; reasonVi?: string } {
  const initPair = `${t.initial}|${s.initial}`;
  const finalPair = `${t.final}|${s.final}`;

  const sameInitial = t.initial === s.initial;
  const sameFinal = t.final === s.final;

  if (CONFUSABLE_INITIAL_PAIRS.has(initPair) && (sameFinal || CONFUSABLE_FINAL_PAIRS.has(finalPair))) {
    return {
      near: true,
      reasonVi: `Nhầm phụ âm đầu "${t.initial || '∅'}" và "${s.initial || '∅'}": phát âm là "${s.pinyin}", chuẩn là "${t.pinyin}".`,
    };
  }

  if (sameInitial && CONFUSABLE_FINAL_PAIRS.has(finalPair)) {
    return {
      near: true,
      reasonVi: `Nhầm vận mẫu "${t.final}" và "${s.final}": cần mở/khép âm cuối chuẩn "${t.pinyin}".`,
    };
  }

  return { near: false };
}

function scoreAlignedPair(target: SyllableInfo, spoken: SyllableInfo | null): CharacterPronunciationFeedback {
  if (!spoken) {
    return {
      index: 0,
      targetChar: target.char,
      spokenChar: '',
      targetPinyin: target.pinyin,
      spokenPinyin: '(bỏ sót)',
      targetTone: target.tone,
      spokenTone: 0,
      acceptedTones: target.acceptedTones,
      status: 'missing',
      score: 0,
      tipVi: `Bạn đọc thiếu chữ "${target.char}" (${target.pinyin}).`,
    };
  }

  const exactChar = target.char === spoken.char;
  const sameSegment = target.initial === spoken.initial && target.final === spoken.final;
  const toneAccepted = target.acceptedTones.includes(spoken.tone);

  if (exactChar || (sameSegment && toneAccepted)) {
    return {
      index: 0,
      targetChar: target.char,
      spokenChar: spoken.char,
      targetPinyin: target.pinyin,
      spokenPinyin: spoken.pinyin,
      targetTone: target.tone,
      spokenTone: spoken.tone,
      acceptedTones: target.acceptedTones,
      status: 'correct',
      score: exactChar ? 100 : 94,
    };
  }

  if (sameSegment && !toneAccepted) {
    return {
      index: 0,
      targetChar: target.char,
      spokenChar: spoken.char,
      targetPinyin: target.pinyin,
      spokenPinyin: spoken.pinyin,
      targetTone: target.tone,
      spokenTone: spoken.tone,
      acceptedTones: target.acceptedTones,
      status: 'tone_error',
      score: 60,
      tipVi: `Sai thanh điệu ở "${target.char}": bạn đọc "${spoken.pinyin}" (thanh ${spoken.tone}), chuẩn là "${target.pinyin}" (thanh ${target.tone}).`,
    };
  }

  const nearCheck = isNearPhonetic(target, spoken);
  if (nearCheck.near) {
    return {
      index: 0,
      targetChar: target.char,
      spokenChar: spoken.char,
      targetPinyin: target.pinyin,
      spokenPinyin: spoken.pinyin,
      targetTone: target.tone,
      spokenTone: spoken.tone,
      acceptedTones: target.acceptedTones,
      status: 'near_phonetic',
      score: 45,
      tipVi: nearCheck.reasonVi,
    };
  }

  return {
    index: 0,
    targetChar: target.char,
    spokenChar: spoken.char,
    targetPinyin: target.pinyin,
    spokenPinyin: spoken.pinyin,
    targetTone: target.tone,
    spokenTone: spoken.tone,
    acceptedTones: target.acceptedTones,
    status: 'wrong',
    score: 0,
    tipVi: `Đọc sai chữ "${target.char}": nghe thành "${spoken.char}" (${spoken.pinyin}), chuẩn là "${target.pinyin}".`,
  };
}

/**
 * Dynamic Programming sequence alignment (Needleman-Wunsch) aligning
 * target syllables to spoken syllables, maximizing phonetic similarity.
 */
function alignSyllables(
  targets: SyllableInfo[],
  spoken: SyllableInfo[]
): Array<SyllableInfo | null> {
  const n = targets.length;
  const m = spoken.length;
  if (m === 0) return new Array(n).fill(null);

  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  const choice: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));

  const GAP = -25;
  for (let i = 1; i <= n; i++) {
    dp[i][0] = dp[i - 1][0] + GAP;
    choice[i][0] = 1; // target gap (missing)
  }
  for (let j = 1; j <= m; j++) {
    dp[0][j] = dp[0][j - 1] + GAP;
    choice[0][j] = 2; // spoken insertion
  }

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const pairScore = scoreAlignedPair(targets[i - 1], spoken[j - 1]).score;
      const matchVal = dp[i - 1][j - 1] + (pairScore >= 90 ? 100 : pairScore >= 45 ? 40 : -30);
      const delVal = dp[i - 1][j] + GAP;
      const insVal = dp[i][j - 1] + GAP;

      if (matchVal >= delVal && matchVal >= insVal) {
        dp[i][j] = matchVal;
        choice[i][j] = 0;
      } else if (delVal >= insVal) {
        dp[i][j] = delVal;
        choice[i][j] = 1;
      } else {
        dp[i][j] = insVal;
        choice[i][j] = 2;
      }
    }
  }

  const aligned: Array<SyllableInfo | null> = new Array(n).fill(null);
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && choice[i][j] === 0) {
      aligned[i - 1] = spoken[j - 1];
      i--;
      j--;
    } else if (i > 0 && (j === 0 || choice[i][j] === 1)) {
      aligned[i - 1] = null;
      i--;
    } else {
      j--;
    }
  }
  return aligned;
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

function computeFluencyScore(targetLen: number, acoustic?: AcousticMetrics): number {
  if (!acoustic || acoustic.durationMs <= 0) return 82;
  const expectedMs = Math.max(800, targetLen * 320);
  const ratio = acoustic.durationMs / expectedMs;
  let tempoScore = 95;
  if (ratio < 0.45) tempoScore = 60;
  else if (ratio > 2.6) tempoScore = 65;
  else if (ratio > 1.8) tempoScore = 80;

  const pitchBonus = acoustic.pitchVariance > 10 ? 5 : 0;
  const volumeBonus = acoustic.voicedRatio > 0.25 ? 0 : -15;
  return Math.max(30, Math.min(100, tempoScore + pitchBonus + volumeBonus));
}

export function evaluatePronunciation(
  targetChinese: string,
  tokens: SentenceToken[],
  alternatives: AsrAlternative[],
  acoustic?: AcousticMetrics
): PronunciationResult {
  const targetSyllables = analyzeTargetSyllables(targetChinese);
  const validAlts = (alternatives || []).filter((a) => stripPunctuation(a.transcript).length > 0);

  if (targetSyllables.length === 0 || validAlts.length === 0) {
    return {
      nativeScore: 0,
      syllableScore: 0,
      toneScore: 0,
      fluencyScore: 0,
      asrConfidence: 0,
      transcript: '',
      isPassable: false,
      summaryVi: 'Chưa nhận được giọng nói tiếng Trung rõ ràng. Hãy thử lại gần micro hơn.',
      wordFeedback: [],
      characterFeedback: [],
      wrongWords: [],
      timestamp: Date.now(),
    };
  }

  let bestAlt = validAlts[0];
  let bestCharFeedback: CharacterPronunciationFeedback[] = [];
  let bestComposite = -1;

  for (const alt of validAlts) {
    const spokenSyllables = analyzeTargetSyllables(alt.transcript);
    const aligned = alignSyllables(targetSyllables, spokenSyllables);
    const charFb = targetSyllables.map((t, idx) => {
      const fb = scoreAlignedPair(t, aligned[idx]);
      return { ...fb, index: idx };
    });

    const avgCharScore =
      charFb.reduce((sum, c) => sum + c.score, 0) / Math.max(1, charFb.length);

    if (avgCharScore > bestComposite) {
      bestComposite = avgCharScore;
      bestAlt = alt;
      bestCharFeedback = charFb;
    }
  }

  const syllableScore = Math.round(
    bestCharFeedback.reduce((sum, c) => sum + (c.status === 'tone_error' ? 88 : c.score), 0) /
      Math.max(1, bestCharFeedback.length)
  );

  const pitchContour = acoustic?.pitchFrames
    ? analyzePitchFromFrames(acoustic.pitchFrames, targetChinese) || undefined
    : undefined;

  // Tighten character feedback if browser STT guessed the Hanzi via context,
  // yet the real acoustic YIN pitch contour was clearly broken (< 58%).
  if (pitchContour) {
    bestCharFeedback = bestCharFeedback.map((cf, idx) => {
      const sylContour = pitchContour.syllables[idx];
      const voicedCount = sylContour
        ? sylContour.userCurve.filter((v) => v !== null).length
        : 0;
      if (
        cf.status === 'correct' &&
        sylContour &&
        voicedCount >= 3 &&
        sylContour.contourScore < 58
      ) {
        return {
          ...cf,
          status: 'tone_error',
          score: Math.min(cf.score, 62),
          tipVi:
            sylContour.feedbackVi ||
            `Đường cong thanh ${sylContour.expectedTone} ở "${cf.targetChar}" chưa chuẩn (${sylContour.contourScore}%).`,
        };
      }
      return cf;
    });
  }

  const toneCorrectCount = bestCharFeedback.filter((c) => c.status === 'correct').length;
  const toneErrorPenalty = bestCharFeedback.filter((c) => c.status === 'tone_error').length * 0.45;
  const textToneScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(((toneCorrectCount + toneErrorPenalty) / Math.max(1, bestCharFeedback.length)) * 100)
    )
  );
  const toneScore = pitchContour
    ? Math.round(textToneScore * 0.55 + pitchContour.overallPitchScore * 0.45)
    : textToneScore;

  const fluencyScore = computeFluencyScore(targetSyllables.length, acoustic);
  const asrConfidencePct = Math.round(
    Math.max(0.55, Math.min(1, bestAlt.confidence || 0.85)) * 100
  );

  // Weighted Native Similarity %:
  // 55% Syllable/Hanzi + 25% Tone + 10% ASR Confidence + 10% Fluency/Cadence
  const rawNative =
    syllableScore * 0.55 + toneScore * 0.25 + asrConfidencePct * 0.1 + fluencyScore * 0.1;
  const nativeScore = Math.max(0, Math.min(100, Math.round(rawNative)));

  // Map character feedback onto segmented sentence tokens
  const wordFeedback: WordPronunciationFeedback[] = [];
  let charCursor = 0;

  tokens.forEach((token, tokenIndex) => {
    if (token.isPunctuation) return;
    const cleanLen = stripPunctuation(token.text).length;
    const slice = bestCharFeedback.slice(charCursor, charCursor + cleanLen);
    charCursor += cleanLen;

    if (slice.length === 0) return;

    const status = worstStatus(slice.map((c) => c.status));
    const avgScore = Math.round(slice.reduce((s, c) => s + c.score, 0) / slice.length);
    const spokenPinyin = slice.map((c) => c.spokenPinyin).join(' ');
    const firstTip = slice.find((c) => c.tipVi)?.tipVi;

    wordFeedback.push({
      tokenIndex,
      token,
      status,
      score: avgScore,
      spokenPinyin,
      tipVi: firstTip,
      characters: slice,
    });
  });

  const wrongWords = wordFeedback.filter((w) => w.status !== 'correct');
  const isPassable = nativeScore >= LEARNING_RULES.MIN_PASSABLE_NATIVE_SCORE;

  let summaryVi = '';
  if (nativeScore >= 92) {
    summaryVi = `Xuất sắc! Phát âm đạt ${nativeScore}% chuẩn bản xứ, thanh điệu và ngữ điệu rất tự nhiên.`;
  } else if (nativeScore >= 78) {
    summaryVi =
      wrongWords.length === 0
        ? `Rất tốt (${nativeScore}%)! Giữ vững nhịp đọc phản xạ này.`
        : `Khá tốt (${nativeScore}%). Chú ý chỉnh lại ${wrongWords.length} từ đánh dấu vàng/đỏ để đạt chuẩn bản xứ.`;
  } else if (nativeScore >= 60) {
    summaryVi = `Đạt mức tạm ổn (${nativeScore}%). Hãy bấm vào các từ màu đỏ/vàng để nghe chậm 0.7x và đọc lại cho chuẩn.`;
  } else {
    summaryVi = `Cần đọc rõ hơn (${nativeScore}%). Đã phát hiện ${wrongWords.length} từ sai âm hoặc sai thanh điệu — hệ thống vẫn ghi nhận lượt luyện nếu bạn đọc đủ câu.`;
  }

  return {
    nativeScore,
    syllableScore,
    toneScore,
    fluencyScore,
    asrConfidence: asrConfidencePct,
    transcript: bestAlt.transcript,
    isPassable,
    summaryVi,
    wordFeedback,
    characterFeedback: bestCharFeedback,
    wrongWords,
    ...(pitchContour ? { pitchContour } : {}),
    timestamp: Date.now(),
  };
}
