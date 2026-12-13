import type {
  GrammarPoint,
  HskLevel,
  LevelDataset,
  SentenceItem,
  VocabItem,
} from '../types';

const levelCache = new Map<HskLevel, LevelDataset>();
const pendingLoads = new Map<HskLevel, Promise<LevelDataset>>();

export async function loadLevelDataset(level: HskLevel): Promise<LevelDataset> {
  const cached = levelCache.get(level);
  if (cached) return cached;

  const inflight = pendingLoads.get(level);
  if (inflight) return inflight;

  const promise = (async () => {
    let vocabMod: { default: VocabItem[] };
    let grammarMod: { default: GrammarPoint[] };
    let sentencesMod: { default: SentenceItem[] };

    switch (level) {
      case 1:
        [vocabMod, grammarMod, sentencesMod] = (await Promise.all([
          import('./vocab/hsk1-vocab.json'),
          import('./grammar/hsk1-grammar.json'),
          import('./sentences/hsk1-sentences.json'),
        ])) as unknown as [
          { default: VocabItem[] },
          { default: GrammarPoint[] },
          { default: SentenceItem[] },
        ];
        break;
      case 2:
        [vocabMod, grammarMod, sentencesMod] = (await Promise.all([
          import('./vocab/hsk2-vocab.json'),
          import('./grammar/hsk2-grammar.json'),
          import('./sentences/hsk2-sentences.json'),
        ])) as unknown as [
          { default: VocabItem[] },
          { default: GrammarPoint[] },
          { default: SentenceItem[] },
        ];
        break;
      case 3:
        [vocabMod, grammarMod, sentencesMod] = (await Promise.all([
          import('./vocab/hsk3-vocab.json'),
          import('./grammar/hsk3-grammar.json'),
          import('./sentences/hsk3-sentences.json'),
        ])) as unknown as [
          { default: VocabItem[] },
          { default: GrammarPoint[] },
          { default: SentenceItem[] },
        ];
        break;
      case 4:
        [vocabMod, grammarMod, sentencesMod] = (await Promise.all([
          import('./vocab/hsk4-vocab.json'),
          import('./grammar/hsk4-grammar.json'),
          import('./sentences/hsk4-sentences.json'),
        ])) as unknown as [
          { default: VocabItem[] },
          { default: GrammarPoint[] },
          { default: SentenceItem[] },
        ];
        break;
    }

    const dataset: LevelDataset = {
      level,
      vocab: vocabMod.default,
      grammar: grammarMod.default,
      sentences: sentencesMod.default,
    };

    levelCache.set(level, dataset);
    pendingLoads.delete(level);
    return dataset;
  })();

  pendingLoads.set(level, promise);
  return promise;
}

export function getCachedLevelDataset(level: HskLevel): LevelDataset | undefined {
  return levelCache.get(level);
}

export function lookupVocabAcrossLoaded(
  hanzi: string,
  vocabId?: string
): VocabItem | undefined {
  for (const ds of levelCache.values()) {
    if (vocabId) {
      const byId = ds.vocab.find((v) => v.vocabId === vocabId);
      if (byId) return byId;
    }
    const byHanzi = ds.vocab.find((v) => v.hanzi === hanzi);
    if (byHanzi) return byHanzi;
  }
  return undefined;
}
