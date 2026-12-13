export type HskLevel = 1 | 2 | 3 | 4;

export interface VocabItem {
  vocabId: string;
  id: number;
  level: HskLevel;
  hanzi: string;
  traditional: string;
  pinyin: string;
  pos: string;
  posVi: string;
  meaningVi: string;
  hanViet: string;
  englishDefs: string[];
  memoryTip: string;
}

export interface GrammarPoint {
  id: string;
  level: HskLevel;
  title: string;
  pattern: string;
  explanationVi: string;
  commonMistakeVi: string;
  exampleChinese?: string;
  examplePinyin?: string;
  exampleVi?: string;
}

export interface SentenceToken {
  text: string;
  pinyin: string;
  toneNumbers: number[];
  meaningVi: string;
  vocabId?: string;
  isPunctuation: boolean;
  isTargetWord: boolean;
}

export interface SentenceItem {
  id: string;
  index: number;
  level: HskLevel;
  unit: number;
  unitTitle: string;
  chinese: string;
  pinyin: string;
  vietnamese: string;
  literalHint: string;
  grammarId: string;
  grammarNote: string;
  targetVocabIds: string[];
  tokens: SentenceToken[];
}

export interface LevelMeta {
  level: HskLevel;
  vocabCount: number;
  sentenceCount: number;
  grammarCount: number;
  units: Array<{ unit: number; unitTitle: string; sentenceCount: number }>;
}

export interface LevelDataset {
  level: HskLevel;
  vocab: VocabItem[];
  grammar: GrammarPoint[];
  sentences: SentenceItem[];
}
