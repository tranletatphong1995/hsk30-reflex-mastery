import { describe, expect, it } from 'vitest';
import { canAdvanceSentence, getScaffoldingState } from '../modules/srs/scaffoldingPolicy';

describe('100-rep scaffolding policy & Pinyin boundary', () => {
  it('shows Pinyin for reps 1..29 (completedReps 0..28)', () => {
    expect(getScaffoldingState(0).currentRep).toBe(1);
    expect(getScaffoldingState(0).showPinyin).toBe(true);

    expect(getScaffoldingState(14).currentRep).toBe(15);
    expect(getScaffoldingState(14).phase).toBe(1);
    expect(getScaffoldingState(14).showPinyin).toBe(true);

    expect(getScaffoldingState(15).currentRep).toBe(16);
    expect(getScaffoldingState(15).phase).toBe(2);
    expect(getScaffoldingState(15).showPinyin).toBe(true);
    expect(getScaffoldingState(15).pinyinOpacity).toBeLessThan(1);

    // Boundary rep 29 (completedReps = 28) still shows Pinyin
    const rep29 = getScaffoldingState(28);
    expect(rep29.currentRep).toBe(29);
    expect(rep29.showPinyin).toBe(true);
  });

  it('strictly hides Pinyin from rep 30 through 100 (completedReps 29..100)', () => {
    for (let completed = 29; completed <= 100; completed++) {
      const state = getScaffoldingState(completed);
      expect(state.showPinyin).toBe(false);
      expect(state.pinyinOpacity).toBe(0);
    }
  });

  it('forces Pinyin hidden when forceNoPinyin is true (Wave Review / Remediation)', () => {
    expect(getScaffoldingState(0, { forceNoPinyin: true }).showPinyin).toBe(false);
  });

  it('locks advancing until 100 repetitions are completed', () => {
    expect(canAdvanceSentence(0)).toBe(false);
    expect(canAdvanceSentence(29)).toBe(false);
    expect(canAdvanceSentence(99)).toBe(false);
    expect(canAdvanceSentence(100)).toBe(true);
  });
});
