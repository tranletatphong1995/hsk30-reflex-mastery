import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { GrammarPoint, SentenceItem, VocabItem } from '../types';

const DATA_DIR = path.resolve('src/data');

describe('HSK 3.0 (Levels 1-4) Curriculum Integrity', () => {
  const cases: Array<{ level: 1 | 2 | 3 | 4; expectedVocab: number; minSentences: number }> = [
    { level: 1, expectedVocab: 300, minSentences: 200 },
    { level: 2, expectedVocab: 200, minSentences: 200 },
    { level: 3, expectedVocab: 500, minSentences: 250 },
    { level: 4, expectedVocab: 1000, minSentences: 350 },
  ];

  for (const c of cases) {
    it(`HSK ${c.level} has exact ${c.expectedVocab} vocab, >=${c.minSentences} unique sentences, 100% vocab & grammar coverage`, () => {
      const vocab: VocabItem[] = JSON.parse(
        fs.readFileSync(path.join(DATA_DIR, 'vocab', `hsk${c.level}-vocab.json`), 'utf8')
      );
      const grammar: GrammarPoint[] = JSON.parse(
        fs.readFileSync(path.join(DATA_DIR, 'grammar', `hsk${c.level}-grammar.json`), 'utf8')
      );
      const sentences: SentenceItem[] = JSON.parse(
        fs.readFileSync(path.join(DATA_DIR, 'sentences', `hsk${c.level}-sentences.json`), 'utf8')
      );

      expect(vocab.length).toBe(c.expectedVocab);
      expect(sentences.length).toBeGreaterThanOrEqual(c.minSentences);

      const seenChinese = new Set<string>();
      const coveredVocab = new Set<string>();
      const grammarUsage = new Map<string, number>(grammar.map((g) => [g.id, 0]));

      for (const v of vocab) {
        expect(v.hanzi.trim().length).toBeGreaterThan(0);
        expect(v.pinyin.trim().length).toBeGreaterThan(0);
        expect(v.meaningVi.trim().length).toBeGreaterThan(0);
      }

      for (const s of sentences) {
        expect(seenChinese.has(s.chinese)).toBe(false);
        seenChinese.add(s.chinese);
        expect(s.vietnamese.trim().length).toBeGreaterThan(0);
        expect(s.pinyin.trim().length).toBeGreaterThan(0);
        expect(s.tokens.map((t) => t.text).join('')).toBe(s.chinese);
        expect(grammarUsage.has(s.grammarId)).toBe(true);
        grammarUsage.set(s.grammarId, (grammarUsage.get(s.grammarId) || 0) + 1);

        for (const vid of s.targetVocabIds) coveredVocab.add(vid);
        for (const v of vocab) {
          if (s.chinese.includes(v.hanzi)) coveredVocab.add(v.vocabId);
        }
      }

      const missingVocab = vocab.filter((v) => !coveredVocab.has(v.vocabId));
      expect(missingVocab).toHaveLength(0);

      for (const [, count] of grammarUsage.entries()) {
        expect(count).toBeGreaterThanOrEqual(2);
      }
    });
  }
});
