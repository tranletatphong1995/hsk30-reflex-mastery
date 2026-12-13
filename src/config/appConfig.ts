import type { HskLevel } from '../types';

export const BRAND = {
  author: 'Vibecoder Antigravity Trần Lê Tất Phong',
  appName: 'HSK 3.0 Reflex Mastery',
  shortName: 'HSK 3.0 Reflex',
  tagline: 'Phản xạ Hán ngữ chuẩn 3.0 • 100 Lần Đọc • Không Pinyin Từ Lần 30',
  sealText: '印',
} as const;

export const LEARNING_RULES = {
  TARGET_REPS: 100,
  /**
   * Rep 1..29 (completedReps 0..28): show Pinyin.
   * Rep 30..100 (completedReps 29..99): strictly HIDE Pinyin!
   */
  PINYIN_HIDE_AT_REP: 30,
  PHASE_1_END: 15,
  PHASE_2_END: 29,
  PHASE_3_END: 70,
  MICRO_MEANING_INTERVAL: 10,
  MEANING_FADE_START_REP: 85,
  EXAM_PASS_SCORE: 85,
  EXAM_MIN_SECTION_SCORE: 75,
  REMEDIATION_REPS: 30,
  REMEDIATION_MIN_SCORE: 80,
  MIN_PASSABLE_NATIVE_SCORE: 60,
} as const;

export interface WaveStepConfig {
  wave: number;
  lag: number;
  baseReps: number;
  direction: 'initial' | 'drop' | 'surge';
  requiresRecall: boolean;
  requiresWriting: boolean;
  labelVi: string;
}

/**
 * Multi-wave reflex consolidation schedule ("Giảm -> Tăng -> Giảm"):
 * Drops from 20 -> 10 -> 6, then surges to 15 (Ebbinghaus retrieval peak),
 * drops to 8, surges again to 18 with writing & reverse recall, then tapers 5 -> 10 -> 4.
 */
export const WAVE_SCHEDULE: WaveStepConfig[] = [
  {
    wave: 1,
    lag: 1,
    baseReps: 20,
    direction: 'initial',
    requiresRecall: true,
    requiresWriting: false,
    labelVi: 'Sóng 1 — Khắc sâu tức thì',
  },
  {
    wave: 2,
    lag: 2,
    baseReps: 10,
    direction: 'drop',
    requiresRecall: false,
    requiresWriting: false,
    labelVi: 'Sóng 2 — Giảm tải giữ nhịp',
  },
  {
    wave: 3,
    lag: 3,
    baseReps: 6,
    direction: 'drop',
    requiresRecall: false,
    requiresWriting: false,
    labelVi: 'Sóng 3 — Nhắc nhẹ phản xạ',
  },
  {
    wave: 4,
    lag: 5,
    baseReps: 15,
    direction: 'surge',
    requiresRecall: true,
    requiresWriting: false,
    labelVi: 'Sóng 4 — Đột kích đỉnh quên ↑',
  },
  {
    wave: 5,
    lag: 8,
    baseReps: 8,
    direction: 'drop',
    requiresRecall: false,
    requiresWriting: false,
    labelVi: 'Sóng 5 — Thả lỏng củng cố',
  },
  {
    wave: 6,
    lag: 12,
    baseReps: 18,
    direction: 'surge',
    requiresRecall: true,
    requiresWriting: true,
    labelVi: 'Sóng 6 — Tổng kiểm phản xạ & Bút thuận ↑',
  },
  {
    wave: 7,
    lag: 20,
    baseReps: 5,
    direction: 'drop',
    requiresRecall: false,
    requiresWriting: false,
    labelVi: 'Sóng 7 — Duy trì nhẹ',
  },
  {
    wave: 8,
    lag: 35,
    baseReps: 10,
    direction: 'surge',
    requiresRecall: true,
    requiresWriting: false,
    labelVi: 'Sóng 8 — Hồi sức dài hạn ↑',
  },
  {
    wave: 9,
    lag: 55,
    baseReps: 4,
    direction: 'drop',
    requiresRecall: false,
    requiresWriting: false,
    labelVi: 'Sóng 9 — Bảo toàn phản xạ',
  },
];

export const WAVE_MAX_DUE_ITEMS_PER_GATE = 3;
export const WAVE_MAX_REPS_PER_GATE = 36;

export const HSK_LEVEL_INFO: Record<
  HskLevel,
  {
    level: HskLevel;
    title: string;
    cefr: string;
    newWords: number;
    cumulativeWords: number;
    badgeColor: string;
    descriptionVi: string;
  }
> = {
  1: {
    level: 1,
    title: 'HSK 1 (Chuẩn 3.0)',
    cefr: 'A1',
    newWords: 300,
    cumulativeWords: 300,
    badgeColor: '#15803D',
    descriptionVi: '300 từ vựng nền tảng chuẩn 3.0 & phản xạ giao tiếp thiết yếu hằng ngày.',
  },
  2: {
    level: 2,
    title: 'HSK 2 (Chuẩn 3.0)',
    cefr: 'A2',
    newWords: 200,
    cumulativeWords: 500,
    badgeColor: '#0284C7',
    descriptionVi: '+200 từ mới (tích lũy 500 từ), câu chữ 把/被 sơ khai, so sánh & hành động.',
  },
  3: {
    level: 3,
    title: 'HSK 3 (Chuẩn 3.0)',
    cefr: 'B1',
    newWords: 500,
    cumulativeWords: 1000,
    badgeColor: '#D97706',
    descriptionVi: '+500 từ mới (tích lũy 1.000 từ), bổ ngữ phức hợp, liên từ & biểu đạt quan điểm.',
  },
  4: {
    level: 4,
    title: 'HSK 4 (Chuẩn 3.0)',
    cefr: 'B2',
    newWords: 1000,
    cumulativeWords: 2000,
    badgeColor: '#C83E2B',
    descriptionVi: '+1.000 từ mới (tích lũy 2.000 từ), văn phong công sở, xã hội & cấu trúc trung cấp.',
  },
};

export const STORAGE_KEY = 'hsk30_reflex_state_v1';
