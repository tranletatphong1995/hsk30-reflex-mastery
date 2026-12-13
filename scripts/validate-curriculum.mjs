import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve('src/data');
const EXPECTED_VOCAB = { 1: 300, 2: 200, 3: 500, 4: 1000 };
const MIN_SENTENCES = { 1: 200, 2: 200, 3: 250, 4: 350 };

let hasFailure = false;

for (const level of [1, 2, 3, 4]) {
  const vocab = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, 'vocab', `hsk${level}-vocab.json`), 'utf8')
  );
  const grammar = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, 'grammar', `hsk${level}-grammar.json`), 'utf8')
  );
  const sentences = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, 'sentences', `hsk${level}-sentences.json`), 'utf8')
  );

  const vocabSet = new Set(vocab.map((v) => v.vocabId));
  const grammarSet = new Set(grammar.map((g) => g.id));
  const coveredVocab = new Set();
  const grammarCount = new Map(grammar.map((g) => [g.id, 0]));
  const seenChinese = new Set();
  const duplicateSentences = [];
  const brokenTokenJoin = [];
  const emptyFields = [];
  const brokenLinks = [];

  for (const v of vocab) {
    if (!v.hanzi || !v.pinyin || !v.meaningVi) {
      emptyFields.push(`vocab:${v.vocabId}`);
    }
  }

  for (const s of sentences) {
    if (!s.chinese || !s.pinyin || !s.vietnamese || !s.grammarId) {
      emptyFields.push(`sentence:${s.id}`);
    }
    if (seenChinese.has(s.chinese)) duplicateSentences.push(s.chinese);
    seenChinese.add(s.chinese);

    if (!grammarSet.has(s.grammarId)) {
      brokenLinks.push(`${s.id}->${s.grammarId}`);
    } else {
      grammarCount.set(s.grammarId, grammarCount.get(s.grammarId) + 1);
    }

    const joined = (s.tokens || []).map((t) => t.text).join('');
    if (joined !== s.chinese) {
      brokenTokenJoin.push(`${s.id}:${joined}!=${s.chinese}`);
    }

    for (const vid of s.targetVocabIds || []) {
      if (vocabSet.has(vid)) coveredVocab.add(vid);
    }
    for (const v of vocab) {
      if (s.chinese.includes(v.hanzi)) {
        coveredVocab.add(v.vocabId);
      }
    }
  }

  const missingVocab = vocab.filter((v) => !coveredVocab.has(v.vocabId));
  const underusedGrammar = [...grammarCount.entries()].filter(([, cnt]) => cnt < 2);

  console.log(`\n[HSK ${level}]`);
  console.log(`  Vocab: ${vocab.length} (expected ${EXPECTED_VOCAB[level]})`);
  console.log(`  Grammar: ${grammar.length}`);
  console.log(`  Sentences: ${sentences.length} (min ${MIN_SENTENCES[level]})`);
  console.log(`  Vocab coverage: ${coveredVocab.size}/${vocab.length} (missing ${missingVocab.length})`);
  console.log(`  Underused grammar (<2): ${underusedGrammar.length}`);
  console.log(`  Duplicate sentences: ${duplicateSentences.length}`);
  console.log(`  Broken token joins: ${brokenTokenJoin.length}`);
  console.log(`  Empty fields: ${emptyFields.length}`);
  console.log(`  Broken grammar links: ${brokenLinks.length}`);

  if (
    vocab.length !== EXPECTED_VOCAB[level] ||
    sentences.length < MIN_SENTENCES[level] ||
    missingVocab.length > 0 ||
    underusedGrammar.length > 0 ||
    duplicateSentences.length > 0 ||
    brokenTokenJoin.length > 0 ||
    emptyFields.length > 0 ||
    brokenLinks.length > 0
  ) {
    hasFailure = true;
    if (missingVocab.length > 0) {
      console.error('  Missing vocab sample:', missingVocab.slice(0, 15).map((v) => `${v.vocabId}:${v.hanzi}`));
    }
    if (underusedGrammar.length > 0) {
      console.error('  Underused grammar:', underusedGrammar);
    }
  }
}

if (hasFailure) {
  console.error('\nCURRICULUM VALIDATION FAILED!');
  process.exit(1);
}
console.log('\nALL HSK 1-4 CURRICULUM CHECKS PASSED 100.0%!');
