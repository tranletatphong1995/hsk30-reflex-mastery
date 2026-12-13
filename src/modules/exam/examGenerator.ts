import type {
  ExamAttempt,
  ExamQuestion,
  GrammarPoint,
  HskLevel,
  SentenceItem,
  VocabItem,
} from '../../types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(arr: T[], rand: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function extractChineseChars(text: string): string[] {
  return [...text].filter((c) => /[\u4e00-\u9fff]/.test(c));
}

/**
 * Generates a fresh randomized 20-question HSK 3.0 Promotion Exam (5 questions x 4 sections).
 * Every retake passes a new seed so questions, distractors, and token orders automatically reset.
 */
export function generateLevelExam(
  level: HskLevel,
  sentences: SentenceItem[],
  vocab: VocabItem[],
  grammar: GrammarPoint[],
  seed: number = Date.now()
): ExamAttempt {
  const rand = mulberry32(seed);
  const vocabMap = new Map(vocab.map((v) => [v.vocabId, v]));
  const grammarMap = new Map(grammar.map((g) => [g.id, g]));

  const shuffledSentences = seededShuffle(sentences, rand);
  const questions: ExamQuestion[] = [];

  // Section 1: Pronunciation without Pinyin (5 Qs)
  const s1Pool = shuffledSentences.slice(0, Math.min(5, shuffledSentences.length));
  s1Pool.forEach((s, idx) => {
    questions.push({
      id: `exam-${seed}-p-${idx + 1}`,
      section: 'pronunciation_no_pinyin',
      sectionTitleVi: 'Phần 1: Phát âm chuẩn không Pinyin',
      promptVi: `Đọc to câu sau bằng tiếng Trung (ẩn hoàn toàn Pinyin):`,
      targetChinese: s.chinese,
      sourceSentenceId: s.id,
      sourceGrammarId: s.grammarId,
      sourceVocabIds: s.targetVocabIds,
    });
  });

  // Section 2: Meaning Reflex Vi -> Zh (or Zh -> Vi MC without Pinyin) (5 Qs)
  const s2Pool = shuffledSentences.slice(5, Math.min(10, shuffledSentences.length));
  s2Pool.forEach((s, idx) => {
    const distractors = seededShuffle(
      sentences.filter((other) => other.id !== s.id),
      rand
    )
      .slice(0, 3)
      .map((d) => d.vietnamese);

    const allOptions = seededShuffle(
      [
        { text: s.vietnamese, correct: true },
        ...distractors.map((d) => ({ text: d, correct: false })),
      ],
      rand
    );

    questions.push({
      id: `exam-${seed}-m-${idx + 1}`,
      section: 'meaning_reflex',
      sectionTitleVi: 'Phần 2: Phản xạ Nghĩa (Không Pinyin)',
      promptVi: `Nhìn câu chữ Hán (hoặc nghe) và chọn đúng nghĩa tiếng Việt:`,
      targetChinese: s.chinese,
      sourceSentenceId: s.id,
      sourceGrammarId: s.grammarId,
      sourceVocabIds: s.targetVocabIds,
      options: allOptions.map((o) => o.text),
      correctOptionIndex: allOptions.findIndex((o) => o.correct),
    });
  });

  // Section 3: Grammar & Sentence Reorder (5 Qs)
  const reorderPool = shuffledSentences
    .filter((s) => s.tokens.filter((t) => !t.isPunctuation).length >= 3)
    .slice(10, 15);
  const fallbackPool =
    reorderPool.length >= 5
      ? reorderPool
      : shuffledSentences.filter((s) => s.tokens.filter((t) => !t.isPunctuation).length >= 2).slice(0, 5);

  fallbackPool.forEach((s, idx) => {
    const cleanTokens = s.tokens.filter((t) => !t.isPunctuation).map((t) => t.text);
    let shuffled = seededShuffle(cleanTokens, rand);
    if (shuffled.join('') === cleanTokens.join('') && cleanTokens.length > 1) {
      shuffled = [...cleanTokens.slice(1), cleanTokens[0]];
    }
    const gPoint = grammarMap.get(s.grammarId);

    questions.push({
      id: `exam-${seed}-g-${idx + 1}`,
      section: 'grammar_reorder',
      sectionTitleVi: 'Phần 3: Ngữ pháp & Ghép câu chuẩn HSK 3.0',
      promptVi: `Sắp xếp các từ sau thành câu hoàn chỉnh mang nghĩa: "${s.vietnamese}"${
        gPoint ? ` (Gợi ý mẫu: ${gPoint.pattern})` : ''
      }`,
      targetChinese: cleanTokens.join(''),
      sourceSentenceId: s.id,
      sourceGrammarId: s.grammarId,
      sourceVocabIds: s.targetVocabIds,
      shuffledTokens: shuffled,
      correctTokensOrder: cleanTokens,
    });
  });

  // Section 4: Hanzi Stroke Writing Quiz (5 Qs)
  const s4Pool = shuffledSentences.slice(15, Math.min(25, shuffledSentences.length));
  const usedChars = new Set<string>();
  let writingCount = 0;

  for (const s of s4Pool) {
    if (writingCount >= 5) break;
    const candidateVocabId = s.targetVocabIds.find((vid) => vocabMap.has(vid)) || s.targetVocabIds[0];
    const vItem = candidateVocabId ? vocabMap.get(candidateVocabId) : undefined;
    const chars = extractChineseChars(vItem?.hanzi || s.chinese);
    const chosenChar = chars.find((c) => !usedChars.has(c)) || chars[0];
    if (!chosenChar) continue;
    usedChars.add(chosenChar);

    writingCount++;
    questions.push({
      id: `exam-${seed}-w-${writingCount}`,
      section: 'hanzi_writing',
      sectionTitleVi: 'Phần 4: Viết chữ Hán đúng bút thuận',
      promptVi: `Viết đúng thứ tự nét chữ "${chosenChar}"${
        vItem ? ` (trong từ "${vItem.hanzi}" — ${vItem.meaningVi})` : ''
      }`,
      targetChar: chosenChar,
      targetWordMeaningVi: vItem?.meaningVi || s.vietnamese,
      targetWordPinyin: vItem?.pinyin || '',
      targetChinese: vItem?.hanzi || chosenChar,
      sourceSentenceId: s.id,
      sourceGrammarId: s.grammarId,
      sourceVocabIds: candidateVocabId ? [candidateVocabId] : s.targetVocabIds,
    });
  }

  return {
    seed,
    level,
    startedAt: Date.now(),
    questions,
    answers: {},
  };
}
