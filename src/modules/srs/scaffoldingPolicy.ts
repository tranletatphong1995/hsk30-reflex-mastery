import type { ScaffoldingState } from '../../types';
import { LEARNING_RULES } from '../../config/appConfig';

/**
 * Computes progressive scaffolding state from completed repetitions (0..100).
 * Strict boundary rule:
 * - currentRep = min(100, completedReps + 1)
 * - Rep 1..29 (completedReps 0..28): showPinyin = true
 * - Rep 30..100 (completedReps 29..99): showPinyin = false (STRICTLY HIDDEN!)
 */
export function getScaffoldingState(
  completedReps: number,
  options: { forceNoPinyin?: boolean } = {}
): ScaffoldingState {
  const clampedCompleted = Math.max(0, Math.min(LEARNING_RULES.TARGET_REPS, Math.floor(completedReps)));
  const currentRep = Math.min(LEARNING_RULES.TARGET_REPS, clampedCompleted + 1);

  const inNoPinyinZone = Boolean(options.forceNoPinyin) || currentRep >= LEARNING_RULES.PINYIN_HIDE_AT_REP;

  if (!inNoPinyinZone && currentRep <= LEARNING_RULES.PHASE_1_END) {
    return {
      phase: 1,
      currentRep,
      completedReps: clampedCompleted,
      showPinyin: true,
      pinyinOpacity: 1,
      showFullMeaning: true,
      showLiteralHint: true,
      showGrammarHighlight: true,
      meaningPromptRequired: false,
      phaseLabelVi: 'Giai đoạn 1/4: Nạp âm chuẩn (Lần 1–15)',
      phaseInstructionVi:
        'Nghe giọng bản xứ, đọc to rõ từng thanh điệu. Chạm vào bất kỳ chữ Hán nào để xem nét viết và nghĩa.',
    };
  }

  if (!inNoPinyinZone && currentRep <= LEARNING_RULES.PHASE_2_END) {
    return {
      phase: 2,
      currentRep,
      completedReps: clampedCompleted,
      showPinyin: true,
      pinyinOpacity: 0.62,
      showFullMeaning: true,
      showLiteralHint: true,
      showGrammarHighlight: true,
      meaningPromptRequired: false,
      phaseLabelVi: 'Giai đoạn 2/4: Gắn nghĩa & Làm mờ Pinyin (Lần 16–29)',
      phaseInstructionVi:
        'Pinyin đang mờ dần — hãy nhìn mặt chữ Hán kết nối trực tiếp với âm thanh và nghĩa tiếng Việt.',
    };
  }

  if (currentRep <= LEARNING_RULES.PHASE_3_END) {
    const isCheckpoint =
      clampedCompleted >= 30 && clampedCompleted % LEARNING_RULES.MICRO_MEANING_INTERVAL === 0;
    return {
      phase: 3,
      currentRep,
      completedReps: clampedCompleted,
      showPinyin: false,
      pinyinOpacity: 0,
      showFullMeaning: true,
      showLiteralHint: false,
      showGrammarHighlight: true,
      meaningPromptRequired: isCheckpoint,
      phaseLabelVi: 'Giai đoạn 3/4: Bỏ Pinyin hoàn toàn (Lần 30–70)',
      phaseInstructionVi:
        'Đã ẩn Pinyin! Nhìn trực tiếp chữ Hán + cấu trúc ngữ pháp để đọc. Nếu quên chữ nào, chạm thẳng vào chữ đó để xem lại.',
    };
  }

  const hideMeaningUntilTap = currentRep >= LEARNING_RULES.MEANING_FADE_START_REP;
  const isCheckpoint =
    clampedCompleted >= 30 && clampedCompleted % LEARNING_RULES.MICRO_MEANING_INTERVAL === 0;

  return {
    phase: 4,
    currentRep,
    completedReps: clampedCompleted,
    showPinyin: false,
    pinyinOpacity: 0,
    showFullMeaning: !hideMeaningUntilTap,
    showLiteralHint: false,
    showGrammarHighlight: true,
    meaningPromptRequired: isCheckpoint,
    phaseLabelVi: 'Giai đoạn 4/4: Phản xạ bản xứ (Lần 71–100)',
    phaseInstructionVi: hideMeaningUntilTap
      ? 'Đọc bật phản xạ tự nhiên không Pinyin, tự nhớ nghĩa trong đầu rồi kiểm tra lại!'
      : 'Tăng tốc nhịp đọc mượt mà như người bản xứ, giữ độ chính xác ≥ 85%.',
  };
}

export function canAdvanceSentence(completedReps: number): boolean {
  return completedReps >= LEARNING_RULES.TARGET_REPS;
}
