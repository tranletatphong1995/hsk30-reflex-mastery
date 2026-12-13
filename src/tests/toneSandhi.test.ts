import { describe, expect, it } from 'vitest';
import { analyzeTargetSyllables } from '../modules/speech/toneSandhi';

describe('toneSandhi rules', () => {
  it('accepts tone 2 for 不 (bù) before a 4th-tone syllable', () => {
    const syllables = analyzeTargetSyllables('不是');
    expect(syllables).toHaveLength(2);
    expect(syllables[0].char).toBe('不');
    expect(syllables[0].acceptedTones).toContain(4);
    expect(syllables[0].acceptedTones).toContain(2);
  });

  it('accepts tone 2 for 一 before 4th tone and tone 4 before 1st/2nd/3rd tone', () => {
    const s1 = analyzeTargetSyllables('一个');
    expect(s1[0].acceptedTones).toContain(2);

    const s2 = analyzeTargetSyllables('一起');
    expect(s2[0].acceptedTones).toContain(4);
  });

  it('accepts tone 2 for consecutive 3rd-tone syllables (3+3 -> 2+3)', () => {
    const syllables = analyzeTargetSyllables('你好');
    expect(syllables[0].tone).toBe(3);
    expect(syllables[0].acceptedTones).toContain(2);
    expect(syllables[0].acceptedTones).toContain(3);
    expect(syllables[1].acceptedTones).toEqual([3]);
  });
});
