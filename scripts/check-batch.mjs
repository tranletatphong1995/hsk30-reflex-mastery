import fs from 'node:fs';
import path from 'node:path';

const batchName = process.argv[2];
if (!batchName) {
  console.error('Usage: node scripts/check-batch.mjs <batchName>');
  process.exit(1);
}

const rawPath = path.resolve(`scripts/raw-hsk30/batches/${batchName}.json`);
const outPath = path.resolve(`scripts/authored/${batchName}.json`);

if (!fs.existsSync(outPath)) {
  console.error(`Missing authored file: ${outPath}`);
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
const authored = JSON.parse(fs.readFileSync(outPath, 'utf8'));

const rawIds = new Set(raw.words.map((w) => w.vocabId));
const authoredIds = new Set((authored.vocab || []).map((w) => w.vocabId));

const missingVocabEntries = [...rawIds].filter((id) => !authoredIds.has(id));
const badVocabFields = (authored.vocab || []).filter(
  (w) => !w.meaningVi || !w.meaningVi.trim() || !w.posVi || !w.posVi.trim()
);

const grammarIds = new Set((raw.grammarTargets || []).map((g) => g.id));
const authoredGrammarIds = new Set((authored.grammar || []).map((g) => g.id));
const missingGrammar = [...grammarIds].filter((id) => !authoredGrammarIds.has(id));

const usedVocabInSentences = new Set();
const grammarUsage = new Map();
for (const gId of grammarIds) grammarUsage.set(gId, 0);

const dupChinese = new Set();
const seenChinese = new Set();
const badSentences = [];

for (const s of authored.sentences || []) {
  if (!s.chinese || !s.vietnamese || !s.grammarId || !Array.isArray(s.targetVocabIds)) {
    badSentences.push(s.chinese || '(empty)');
  }
  if (seenChinese.has(s.chinese)) dupChinese.add(s.chinese);
  seenChinese.add(s.chinese);

  if (grammarUsage.has(s.grammarId)) {
    grammarUsage.set(s.grammarId, grammarUsage.get(s.grammarId) + 1);
  }

  for (const vid of s.targetVocabIds || []) {
    usedVocabInSentences.add(vid);
  }
  for (const w of raw.words) {
    if (s.chinese && s.chinese.includes(w.hanzi)) {
      usedVocabInSentences.add(w.vocabId);
    }
  }
}

const uncoveredWords = raw.words
  .filter((w) => !usedVocabInSentences.has(w.vocabId))
  .map((w) => `${w.vocabId}:${w.hanzi}`);

const underusedGrammar = [...grammarUsage.entries()].filter(([, cnt]) => cnt < 2);

console.log(`=== Batch Check: ${batchName} ===`);
console.log(`Vocab authored: ${authored.vocab?.length || 0} / ${raw.words.length}`);
console.log(`Missing vocab entries: ${missingVocabEntries.length}`);
console.log(`Bad vocab fields: ${badVocabFields.length}`);
console.log(`Grammar authored: ${authored.grammar?.length || 0} / ${grammarIds.size}`);
console.log(`Missing grammar: ${missingGrammar.length}`);
console.log(`Sentences count: ${authored.sentences?.length || 0} (min ${raw.minSentences})`);
console.log(`Uncovered words: ${uncoveredWords.length}`, uncoveredWords.slice(0, 20));
console.log(`Underused grammar (<2): ${underusedGrammar.length}`, underusedGrammar);
console.log(`Duplicate sentences: ${dupChinese.size}`);
console.log(`Bad sentences: ${badSentences.length}`);

if (
  missingVocabEntries.length ||
  badVocabFields.length ||
  missingGrammar.length ||
  uncoveredWords.length ||
  underusedGrammar.length ||
  dupChinese.size ||
  badSentences.length ||
  (authored.sentences?.length || 0) < raw.minSentences
) {
  process.exit(1);
}
console.log('BATCH PASSED 100%!');
