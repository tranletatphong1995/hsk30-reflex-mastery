import fs from 'node:fs';
import path from 'node:path';
import { pinyin } from 'pinyin-pro';

const AUTHORED_DIR = path.resolve('scripts/authored');
const DATA_DIR = path.resolve('src/data');
fs.mkdirSync(path.join(DATA_DIR, 'vocab'), { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'grammar'), { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'sentences'), { recursive: true });

const BATCHES_BY_LEVEL = {
  1: ['hsk1-p1', 'hsk1-p2'],
  2: ['hsk2-all'],
  3: ['hsk3-p1', 'hsk3-p2'],
  4: ['hsk4-p1', 'hsk4-p2', 'hsk4-p3', 'hsk4-p4'],
};

const PUNCTUATION_SET = new Set([
  '，', '。', '？', '！', '、', '；', '：', '“', '”', '‘', '’', '（', '）', '《', '》', '…', '—', ',', '.', '?', '!', ' ',
]);

// Extra ultra-common function words/pronouns for cleaner segmentation when a lower-level sentence uses words from same or adjacent level
const EXTRA_DICT = new Map([
  ['我们', 'chúng tôi, chúng ta'],
  ['你们', 'các bạn'],
  ['他们', 'họ, bọn họ'],
  ['她们', 'các cô ấy'],
  ['这里', 'ở đây'],
  ['那里', 'ở đó'],
  ['哪儿', 'ở đâu'],
  ['这儿', 'chỗ này'],
  ['那儿', 'chỗ kia'],
  ['什么时候', 'khi nào'],
  ['怎么', 'như thế nào'],
  ['为什么', 'tại sao'],
  ['一点儿', 'một chút'],
  ['一会儿', 'một lát'],
  ['的时候', 'lúc, khi'],
]);

function computePinyinAndTones(text) {
  const details = pinyin(text, { type: 'all', toneType: 'symbol' });
  const py = details.map((d) => d.pinyin || d.origin).join('');
  const tones = details.map((d) => {
    const n = d.num;
    return n === 0 || n === 5 || !n ? 5 : n;
  });
  return { pinyin: py, tones };
}

function segmentSentence(chinese, globalVocabMap, targetVocabIdSet) {
  const tokens = [];
  const chars = [...chinese];
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];
    if (PUNCTUATION_SET.has(ch)) {
      tokens.push({
        text: ch,
        pinyin: '',
        toneNumbers: [],
        meaningVi: '',
        isPunctuation: true,
        isTargetWord: false,
      });
      i += 1;
      continue;
    }

    // Maximal match up to length 4
    let matchedText = '';
    let matchedEntry = null;

    for (let len = Math.min(4, chars.length - i); len >= 1; len--) {
      const slice = chars.slice(i, i + len).join('');
      if ([...slice].some((c) => PUNCTUATION_SET.has(c))) continue;
      if (globalVocabMap.has(slice)) {
        matchedText = slice;
        matchedEntry = globalVocabMap.get(slice);
        break;
      }
      if (len > 1 && EXTRA_DICT.has(slice)) {
        matchedText = slice;
        matchedEntry = { meaningVi: EXTRA_DICT.get(slice), vocabId: undefined };
        break;
      }
    }

    if (!matchedText) {
      matchedText = ch;
      matchedEntry = globalVocabMap.get(ch) || null;
    }

    const { pinyin: tokPy, tones } = computePinyinAndTones(matchedText);
    const vocabId = matchedEntry?.vocabId;
    const meaningVi = matchedEntry?.meaningVi || '';

    tokens.push({
      text: matchedText,
      pinyin: tokPy,
      toneNumbers: tones,
      meaningVi,
      ...(vocabId ? { vocabId } : {}),
      isPunctuation: false,
      isTargetWord: Boolean(vocabId && targetVocabIdSet.has(vocabId)),
    });

    i += [...matchedText].length;
  }

  return tokens;
}

function main() {
  const allLoadedByLevel = {};
  const globalVocabByHanzi = new Map();

  for (const level of [1, 2, 3, 4]) {
    const vocab = [];
    const grammar = [];
    const sentences = [];

    for (const batchName of BATCHES_BY_LEVEL[level]) {
      const p = path.join(AUTHORED_DIR, `${batchName}.json`);
      if (!fs.existsSync(p)) {
        throw new Error(`Missing authored batch: ${p}`);
      }
      const data = JSON.parse(fs.readFileSync(p, 'utf8'));
      vocab.push(...data.vocab);
      grammar.push(...data.grammar);
      sentences.push(...data.sentences);
    }

    allLoadedByLevel[level] = { vocab, grammar, sentences };
    for (const v of vocab) {
      if (!globalVocabByHanzi.has(v.hanzi)) {
        globalVocabByHanzi.set(v.hanzi, v);
      }
    }
  }

  const levelMetaList = [];

  for (const level of [1, 2, 3, 4]) {
    const { vocab, grammar, sentences } = allLoadedByLevel[level];

    // Sort vocab by original id
    vocab.sort((a, b) => a.id - b.id);

    // Deduplicate sentences while preserving order and attaching index + tokens + pinyin
    const seen = new Set();
    const enrichedSentences = [];

    for (const s of sentences) {
      const trimmed = (s.chinese || '').trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);

      const index = enrichedSentences.length;
      const targetSet = new Set(s.targetVocabIds || []);
      // Also mark any level vocab word contained in sentence
      for (const v of vocab) {
        if (trimmed.includes(v.hanzi)) {
          targetSet.add(v.vocabId);
        }
      }

      const tokens = segmentSentence(trimmed, globalVocabByHanzi, targetSet);
      const sentPinyin = pinyin(trimmed, { toneType: 'symbol' });

      enrichedSentences.push({
        id: `hsk${level}-s${String(index + 1).padStart(4, '0')}`,
        index,
        level,
        unit: Number(s.unit) || 1,
        unitTitle: s.unitTitle || `Bài ${s.unit || 1}`,
        chinese: trimmed,
        pinyin: sentPinyin,
        vietnamese: (s.vietnamese || '').trim(),
        literalHint: (s.literalHint || '').trim(),
        grammarId: s.grammarId,
        grammarNote: (s.grammarNote || '').trim(),
        targetVocabIds: Array.from(targetSet),
        tokens,
      });
    }

    // Attach example sentence to grammar points if missing
    const enrichedGrammar = grammar.map((g) => {
      const sample = enrichedSentences.find((s) => s.grammarId === g.id);
      return {
        ...g,
        exampleChinese: g.exampleChinese || sample?.chinese || '',
        examplePinyin: g.examplePinyin || sample?.pinyin || '',
        exampleVi: g.exampleVi || sample?.vietnamese || '',
      };
    });

    // Compute unit stats
    const unitMap = new Map();
    for (const s of enrichedSentences) {
      if (!unitMap.has(s.unit)) {
        unitMap.set(s.unit, { unit: s.unit, unitTitle: s.unitTitle, sentenceCount: 0 });
      }
      unitMap.get(s.unit).sentenceCount += 1;
    }

    levelMetaList.push({
      level,
      vocabCount: vocab.length,
      sentenceCount: enrichedSentences.length,
      grammarCount: enrichedGrammar.length,
      units: Array.from(unitMap.values()).sort((a, b) => a.unit - b.unit),
    });

    fs.writeFileSync(
      path.join(DATA_DIR, 'vocab', `hsk${level}-vocab.json`),
      JSON.stringify(vocab, null, 2),
      'utf8'
    );
    fs.writeFileSync(
      path.join(DATA_DIR, 'grammar', `hsk${level}-grammar.json`),
      JSON.stringify(enrichedGrammar, null, 2),
      'utf8'
    );
    fs.writeFileSync(
      path.join(DATA_DIR, 'sentences', `hsk${level}-sentences.json`),
      JSON.stringify(enrichedSentences, null, 2),
      'utf8'
    );

    console.log(
      `Built HSK ${level}: vocab=${vocab.length}, grammar=${enrichedGrammar.length}, sentences=${enrichedSentences.length}, units=${unitMap.size}`
    );
  }

  const metaTs = `import type { HskLevel, LevelMeta } from '../types';

export const LEVEL_META: Record<HskLevel, LevelMeta> = ${JSON.stringify(
    Object.fromEntries(levelMetaList.map((m) => [m.level, m])),
    null,
    2
  )} as Record<HskLevel, LevelMeta>;
`;

  fs.writeFileSync(path.join(DATA_DIR, 'levelMeta.ts'), metaTs, 'utf8');
  console.log('Generated src/data/levelMeta.ts successfully!');
}

main();
