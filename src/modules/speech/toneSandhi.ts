import { pinyin } from 'pinyin-pro';

export interface SyllableInfo {
  char: string;
  pinyin: string;
  pinyinNoTone: string;
  initial: string;
  final: string;
  tone: number; // 1, 2, 3, 4, or 5 for neutral
  acceptedTones: number[];
}

const PUNCTUATION_REGEX = /[\s\p{P}\p{S}]/u;

export function stripToneMarks(str: string): string {
  return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function stripPunctuation(text: string): string {
  return (text || '').replace(/[\s\p{P}\p{S}]/gu, '');
}

export function isChineseChar(ch: string): boolean {
  return /[\u4e00-\u9fff]/.test(ch);
}

/**
 * Extracts per-character phonological data using pinyin-pro,
 * then applies Mandarin tone sandhi rules (一, 不, and consecutive 3rd tones).
 */
export function analyzeTargetSyllables(chineseText: string): SyllableInfo[] {
  const clean = stripPunctuation(chineseText);
  if (!clean) return [];

  const detailed = pinyin(clean, {
    type: 'all',
    toneType: 'symbol',
  });

  const base: SyllableInfo[] = detailed.map((item) => {
    const tone = item.num === 0 || item.num === 5 ? 5 : item.num || 5;
    const initial = item.initial || '';
    const finalNoTone = stripToneMarks(item.final || '');
    return {
      char: item.origin,
      pinyin: item.pinyin || item.origin,
      pinyinNoTone: `${initial}${finalNoTone}` || item.origin,
      initial,
      final: finalNoTone,
      tone,
      acceptedTones: [tone],
    };
  });

  return applyToneSandhi(base);
}

/**
 * Applies standard Mandarin tone sandhi:
 * 1. 不 (bù, tone 4) -> tone 2 before another tone 4 (accepted: [2, 4])
 * 2. 一 (yī, tone 1) -> tone 2 before tone 4, tone 4 before tones 1/2/3 (accepted: [1, sandhi])
 * 3. Consecutive 3rd tones: 3 + 3 -> 2 + 3 (accepted: [2, 3] for non-final 3rd tones)
 */
export function applyToneSandhi(syllables: SyllableInfo[]): SyllableInfo[] {
  const result = syllables.map((s) => ({
    ...s,
    acceptedTones: [...s.acceptedTones],
  }));

  for (let i = 0; i < result.length; i++) {
    const curr = result[i];
    const next = result[i + 1];
    if (!next) continue;

    // Rule 1: 不 before 4th tone (pinyin-pro may already emit tone 2, so accept both 2 and 4)
    if (curr.char === '不' && next.tone === 4) {
      if (!curr.acceptedTones.includes(2)) curr.acceptedTones.push(2);
      if (!curr.acceptedTones.includes(4)) curr.acceptedTones.push(4);
    }

    // Rule 2: 一 sandhi (pinyin-pro may already emit sandhi tone, so accept base 1 + sandhi)
    if (curr.char === '一') {
      if (!curr.acceptedTones.includes(1)) curr.acceptedTones.push(1);
      if (next.tone === 4) {
        if (!curr.acceptedTones.includes(2)) curr.acceptedTones.push(2);
      } else if (next.tone === 1 || next.tone === 2 || next.tone === 3) {
        if (!curr.acceptedTones.includes(4)) curr.acceptedTones.push(4);
      }
    }

    // Rule 3: 3 + 3 -> 2 + 3
    if (curr.tone === 3 && next.tone === 3) {
      if (!curr.acceptedTones.includes(2)) curr.acceptedTones.push(2);
    }
  }

  return result;
}

export function isPunctuationOnly(text: string): boolean {
  return !text || [...text].every((c) => PUNCTUATION_REGEX.test(c));
}
