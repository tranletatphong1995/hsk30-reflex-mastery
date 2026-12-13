import type { GeminiQuotaState, SpeechEngineMode } from '../../types';

export const DEFAULT_GEMINI_DAILY_LIMIT = 250;

const PT_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function getPacificParts(utcMs: number): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const parts = PT_FORMATTER.formatToParts(new Date(utcMs));
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

function pacificMidnightUtcMs(year: number, month: number, day: number): number {
  // Normalize month/day overflows via UTC Date
  const norm = new Date(Date.UTC(year, month - 1, day, 8, 0, 0, 0));
  const probeMs = norm.getTime();
  const pt = getPacificParts(probeMs);
  // If probe in PT is 01:00 (PDT, UTC-7), subtract 1h; if 00:00 (PST, UTC-8), delta is 0.
  const offsetHours = pt.hour >= 12 ? pt.hour - 24 : pt.hour;
  return probeMs - offsetHours * 3600_000 - pt.minute * 60_000 - pt.second * 1000;
}

/**
 * Computes the current Gemini API free-tier daily window [cycleStartAt, nextResetAt)
 * anchored to 00:00:00 America/Los_Angeles (Pacific Time), handling PST/PDT automatically.
 */
export function computePacificDayWindow(nowMs: number = Date.now()): {
  cycleStartAt: number;
  nextResetAt: number;
  ptDateKey: string;
} {
  const pt = getPacificParts(nowMs);
  const cycleStartAt = pacificMidnightUtcMs(pt.year, pt.month, pt.day);
  const nextDayUtc = new Date(Date.UTC(pt.year, pt.month - 1, pt.day + 1));
  const nextResetAt = pacificMidnightUtcMs(
    nextDayUtc.getUTCFullYear(),
    nextDayUtc.getUTCMonth() + 1,
    nextDayUtc.getUTCDate()
  );
  const ptDateKey = `${pt.year}-${String(pt.month).padStart(2, '0')}-${String(pt.day).padStart(2, '0')}`;
  return { cycleStartAt, nextResetAt, ptDateKey };
}

export function createInitialGeminiQuotaState(nowMs: number = Date.now()): GeminiQuotaState {
  const { cycleStartAt, nextResetAt } = computePacificDayWindow(nowMs);
  return {
    enginePreference: 'auto',
    customKey: '',
    model: 'gemini-2.5-flash',
    dailyRequestLimit: DEFAULT_GEMINI_DAILY_LIMIT,
    usedRequestsToday: 0,
    usedSecondsToday: 0,
    cycleStartAt,
    nextResetAt,
    dailyExhausted: false,
    rpmCooldownUntil: 0,
  };
}

/**
 * Automatically resets daily usage and exhaustion flags at 00:00 Pacific Time,
 * and clears expired per-minute cooldowns.
 */
export function reconcileGeminiQuota(
  quota: GeminiQuotaState,
  nowMs: number = Date.now()
): GeminiQuotaState {
  const { cycleStartAt, nextResetAt } = computePacificDayWindow(nowMs);
  const rolledOver =
    nowMs >= quota.nextResetAt ||
    cycleStartAt !== quota.cycleStartAt ||
    nextResetAt !== quota.nextResetAt;

  if (rolledOver) {
    return {
      ...quota,
      cycleStartAt,
      nextResetAt,
      usedRequestsToday: 0,
      usedSecondsToday: 0,
      dailyExhausted: false,
      rpmCooldownUntil: 0,
    };
  }

  if (quota.rpmCooldownUntil > 0 && nowMs >= quota.rpmCooldownUntil) {
    return {
      ...quota,
      rpmCooldownUntil: 0,
    };
  }

  return quota;
}

export function recordGeminiUsage(
  quota: GeminiQuotaState,
  audioSeconds: number,
  nowMs: number = Date.now()
): GeminiQuotaState {
  const current = reconcileGeminiQuota(quota, nowMs);
  const nextReqs = current.usedRequestsToday + 1;
  const nextSecs = current.usedSecondsToday + Math.max(1, Math.ceil(audioSeconds));
  const hitCap = nextReqs >= Math.max(1, current.dailyRequestLimit);

  return {
    ...current,
    usedRequestsToday: nextReqs,
    usedSecondsToday: nextSecs,
    dailyExhausted: hitCap ? true : current.dailyExhausted,
  };
}

export function markGeminiDailyExhausted(
  quota: GeminiQuotaState,
  nowMs: number = Date.now()
): GeminiQuotaState {
  const current = reconcileGeminiQuota(quota, nowMs);
  return {
    ...current,
    dailyExhausted: true,
    rpmCooldownUntil: 0,
  };
}

export function markGeminiRpmCooldown(
  quota: GeminiQuotaState,
  retryAfterSec: number = 60,
  nowMs: number = Date.now()
): GeminiQuotaState {
  const current = reconcileGeminiQuota(quota, nowMs);
  return {
    ...current,
    rpmCooldownUntil: nowMs + Math.max(10, retryAfterSec) * 1000,
  };
}

export function formatCountdownVi(diffMs: number): string {
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs} giờ ${mins} phút`;
  if (mins > 0) return `${mins} phút`;
  return `${secs} giây`;
}

export function formatResetTimeVi(nextResetAt: number): string {
  return new Date(nextResetAt).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
}

export interface GeminiEngineResolution {
  engine: SpeechEngineMode;
  reconciledQuota: GeminiQuotaState;
  hasCredentials: boolean;
  remainingRequests: number;
  isRpmCooldown: boolean;
  rpmRemainingSec: number;
  resetCountdownVi: string;
  resetTimeVi: string;
  reasonVi: string;
}

export function resolveActiveSpeechEngine(
  quota: GeminiQuotaState,
  serverConfigured: boolean,
  nowMs: number = Date.now()
): GeminiEngineResolution {
  const reconciled = reconcileGeminiQuota(quota, nowMs);
  const hasCredentials = serverConfigured || Boolean(reconciled.customKey.trim());
  const remainingRequests = Math.max(0, reconciled.dailyRequestLimit - reconciled.usedRequestsToday);
  const isRpmCooldown = reconciled.rpmCooldownUntil > nowMs;
  const rpmRemainingSec = isRpmCooldown
    ? Math.max(1, Math.ceil((reconciled.rpmCooldownUntil - nowMs) / 1000))
    : 0;
  const resetCountdownVi = formatCountdownVi(reconciled.nextResetAt - nowMs);
  const resetTimeVi = formatResetTimeVi(reconciled.nextResetAt);

  if (reconciled.enginePreference === 'free_only') {
    return {
      engine: 'free',
      reconciledQuota: reconciled,
      hasCredentials,
      remainingRequests,
      isRpmCooldown: false,
      rpmRemainingSec: 0,
      resetCountdownVi,
      resetTimeVi,
      reasonVi: 'Đang chọn chế độ Free trình duyệt thủ công.',
    };
  }

  if (!hasCredentials) {
    return {
      engine: 'free',
      reconciledQuota: reconciled,
      hasCredentials: false,
      remainingRequests,
      isRpmCooldown: false,
      rpmRemainingSec: 0,
      resetCountdownVi,
      resetTimeVi,
      reasonVi: 'Chưa gắn Gemini API Key (miễn phí, không cần thẻ) — đang chạy bộ chấm Free.',
    };
  }

  if (reconciled.dailyExhausted || remainingRequests <= 0) {
    return {
      engine: 'free',
      reconciledQuota: reconciled,
      hasCredentials: true,
      remainingRequests: 0,
      isRpmCooldown: false,
      rpmRemainingSec: 0,
      resetCountdownVi,
      resetTimeVi,
      reasonVi: `Đã dùng hết hạn mức Gemini hôm nay. Tự chuyển sang Free và tự quay lại Gemini sau ${resetCountdownVi} (lúc ${resetTimeVi}).`,
    };
  }

  if (isRpmCooldown) {
    return {
      engine: 'free',
      reconciledQuota: reconciled,
      hasCredentials: true,
      remainingRequests,
      isRpmCooldown: true,
      rpmRemainingSec,
      resetCountdownVi,
      resetTimeVi,
      reasonVi: `Gemini tạm nghỉ tránh giới hạn phút — Đang chạy Free và tự về Gemini sau ${rpmRemainingSec} giây.`,
    };
  }

  return {
    engine: 'gemini',
    reconciledQuota: reconciled,
    hasCredentials: true,
    remainingRequests,
    isRpmCooldown: false,
    rpmRemainingSec: 0,
    resetCountdownVi,
    resetTimeVi,
    reasonVi: `Đang dùng Gemini Audio Khắt Khe (còn ${remainingRequests}/${reconciled.dailyRequestLimit} lượt hôm nay).`,
  };
}
