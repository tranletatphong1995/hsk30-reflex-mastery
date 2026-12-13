import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('scripts/raw-hsk30');
const BATCH_DIR = path.join(OUT_DIR, 'batches');
fs.mkdirSync(BATCH_DIR, { recursive: true });

function ghFetchContent(repoPath) {
  const b64 = execFileSync('gh', ['api', repoPath, '--jq', '.content'], {
    encoding: 'utf8',
    maxBuffer: 25 * 1024 * 1024,
  });
  return Buffer.from(b64.replace(/\s+/g, ''), 'base64').toString('utf8');
}

function normalizePinyinKey(str) {
  return (str || '').toLowerCase().replace(/\s+/g, '').trim();
}

async function main() {
  console.log('Fetching official HSK 3.0 datasets from GitHub...');

  const grammarRaw = ghFetchContent(
    'repos/yudistiraashadi/hsk-3-0-study-reference/contents/data/hsk-1-to-3-grammar-90-patterns.json'
  );
  fs.writeFileSync(path.join(OUT_DIR, 'hsk1-3-grammar.json'), grammarRaw, 'utf8');
  const grammarList = JSON.parse(grammarRaw);
  console.log(`Fetched grammar patterns: ${grammarList.length}`);

  const allMergedByLevel = {};

  for (const lvl of [1, 2, 3, 4]) {
    const uranJson = JSON.parse(
      ghFetchContent(
        `repos/uranbekanarbaev/hsk-3.0-vocabulary-dataset/contents/data/by-level/hsk-${lvl}.json`
      )
    );
    const bezJson = JSON.parse(
      ghFetchContent(`repos/bezlant/hsk-3-vocabulary/contents/by-level/hsk-${lvl}.json`)
    );

    const bezMapExact = new Map();
    const bezMapHanzi = new Map();
    for (const item of bezJson) {
      const key = `${item.simplified}__${normalizePinyinKey(item.pinyin)}`;
      bezMapExact.set(key, item);
      if (!bezMapHanzi.has(item.simplified)) {
        bezMapHanzi.set(item.simplified, item);
      }
    }

    const merged = uranJson.map((entry, idx) => {
      const exact = bezMapExact.get(`${entry.hanzi}__${normalizePinyinKey(entry.pinyin)}`);
      const fallback = bezMapHanzi.get(entry.hanzi);
      const ref = exact || fallback;

      return {
        vocabId: `hsk${lvl}-${String(idx + 1).padStart(4, '0')}`,
        id: entry.id,
        level: lvl,
        hanzi: entry.hanzi,
        traditional: ref?.traditional || entry.hanzi,
        pinyin: entry.pinyin,
        pos: entry.part_of_speech || '',
        englishDefs: ref?.definitions || [],
      };
    });

    allMergedByLevel[lvl] = merged;
    fs.writeFileSync(
      path.join(OUT_DIR, `hsk-${lvl}-merged.json`),
      JSON.stringify(merged, null, 2),
      'utf8'
    );
    console.log(`HSK ${lvl}: ${merged.length} entries merged`);
  }

  // Create 9 balanced batches for parallel authoring
  const batchSpecs = [
    { name: 'hsk1-p1', level: 1, start: 0, end: 150 },
    { name: 'hsk1-p2', level: 1, start: 150, end: 300 },
    { name: 'hsk2-all', level: 2, start: 0, end: 200 },
    { name: 'hsk3-p1', level: 3, start: 0, end: 250 },
    { name: 'hsk3-p2', level: 3, start: 250, end: 500 },
    { name: 'hsk4-p1', level: 4, start: 0, end: 250 },
    { name: 'hsk4-p2', level: 4, start: 250, end: 500 },
    { name: 'hsk4-p3', level: 4, start: 500, end: 750 },
    { name: 'hsk4-p4', level: 4, start: 750, end: 1000 },
  ];

  for (const spec of batchSpecs) {
    const slice = allMergedByLevel[spec.level].slice(spec.start, spec.end);
    const payload = {
      batchName: spec.name,
      level: spec.level,
      count: slice.length,
      words: slice,
    };
    fs.writeFileSync(
      path.join(BATCH_DIR, `${spec.name}.json`),
      JSON.stringify(payload, null, 2),
      'utf8'
    );
    console.log(`Created batch ${spec.name}: ${slice.length} words`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
