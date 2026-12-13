export interface AzureQuotaState {
  enginePreference: 'auto' | 'free_only';
  customKey: string;
  customRegion: string;
  monthlyLimitSeconds: number;
  cycleAnchorDate: string;
  cycleStartAt: number;
  nextResetAt: number;
  usedSeconds: number;
  exhaustedUntilReset: boolean;
  exhaustedReason?: 'local_5h_cap' | 'azure_quota_http';
}

export type LegacyAzureEngineMode = 'azure' | 'free';

export const AZURE_FREE_LIMIT_SECONDS = 5 * 60 * 60; // 18,000 seconds = 5 hours/month

function parseAnchorDate(anchorDateIso: string): { year: number; monthZero: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((anchorDateIso || '').trim());
  if (!match) {
    const now = new Date();
    return {
      year: now.getUTCFullYear(),
      monthZero: now.getUTCMonth(),
      day: now.getUTCDate(),
    };
  }
  return {
    year: Number(match[1]),
    monthZero: Math.max(0, Math.min(11, Number(match[2]) - 1)),
    day: Math.max(1, Math.min(31, Number(match[3]))),
  };
}

function makeClampedUtc(
  baseYear: number,
  baseMonthZero: number,
  anchorDay: number,
  monthOffset: number
): number {
  const targetMonthZero = baseMonthZero + monthOffset;
  const daysInTargetMonth = new Date(
    Date.UTC(baseYear, targetMonthZero + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(anchorDay, daysInTargetMonth);
  return Date.UTC(baseYear, targetMonthZero, clampedDay, 0, 0, 0, 0);
}

/**
 * Computes the current monthly quota window [cycleStartAt, nextResetAt)
 * anchored to the day the user created their Azure Speech F0 resource.
 */
export function computeCycleWindow(
  anchorDateIso: string,
  nowMs: number = Date.now()
): { cycleStartAt: number; nextResetAt: number } {
  const { year, monthZero, day } = parseAnchorDate(anchorDateIso);
  const firstStart = makeClampedUtc(year, monthZero, day, 0);

  if (nowMs < firstStart) {
    return {
      cycleStartAt: firstStart,
      nextResetAt: makeClampedUtc(year, monthZero, day, 1),
    };
  }

  const nowDate = new Date(nowMs);
  const approxMonths = Math.max(
    0,
    (nowDate.getUTCFullYear() - year) * 12 + (nowDate.getUTCMonth() - monthZero) - 1
  );

  let offset = approxMonths;
  while (makeClampedUtc(year, monthZero, day, offset + 1) <= nowMs) {
    offset++;
  }

  return {
    cycleStartAt: makeClampedUtc(year, monthZero, day, offset),
    nextResetAt: makeClampedUtc(year, monthZero, day, offset + 1),
  };
}

export function createInitialAzureQuotaState(nowMs: number = Date.now()): AzureQuotaState {
  const anchorDate = new Date(nowMs).toISOString().slice(0, 10);
  const { cycleStartAt, nextResetAt } = computeCycleWindow(anchorDate, nowMs);
  return {
    enginePreference: 'auto',
    customKey: '',
    customRegion: 'southeastasia',
    monthlyLimitSeconds: AZURE_FREE_LIMIT_SECONDS,
    cycleAnchorDate: anchorDate,
    cycleStartAt,
    nextResetAt,
    usedSeconds: 0,
    exhaustedUntilReset: false,
  };
}

/**
 * Automatically resets usedSeconds and exhaustion flags when nowMs passes nextResetAt,
 * allowing seamless automatic switch back from Free -> Azure.
 */
export function reconcileQuotaCycle(
  quota: AzureQuotaState,
  nowMs: number = Date.now()
): AzureQuotaState {
  const { cycleStartAt, nextResetAt } = computeCycleWindow(quota.cycleAnchorDate, nowMs);
  const rolledOver =
    nowMs >= quota.nextResetAt ||
    cycleStartAt !== quota.cycleStartAt ||
    nextResetAt !== quota.nextResetAt;

  if (!rolledOver) {
    return quota;
  }

  return {
    ...quota,
    cycleStartAt,
    nextResetAt,
    usedSeconds: 0,
    exhaustedUntilReset: false,
    exhaustedReason: undefined,
  };
}

export function recordAzureUsage(
  quota: AzureQuotaState,
  audioSeconds: number,
  nowMs: number = Date.now()
): AzureQuotaState {
  const current = reconcileQuotaCycle(quota, nowMs);
  const bill = Math.max(1, Math.ceil(audioSeconds));
  const nextUsed = Math.min(current.monthlyLimitSeconds, current.usedSeconds + bill);
  const hitCap = nextUsed >= current.monthlyLimitSeconds;

  return {
    ...current,
    usedSeconds: nextUsed,
    exhaustedUntilReset: hitCap ? true : current.exhaustedUntilReset,
    exhaustedReason: hitCap ? 'local_5h_cap' : current.exhaustedReason,
  };
}

export function markAzureExhaustedByServer(
  quota: AzureQuotaState,
  nowMs: number = Date.now()
): AzureQuotaState {
  const current = reconcileQuotaCycle(quota, nowMs);
  return {
    ...current,
    exhaustedUntilReset: true,
    exhaustedReason: 'azure_quota_http',
  };
}

export function formatRemainingTimeVi(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}g ${mins}p`;
  if (mins > 0) return `${mins}p ${secs}s`;
  return `${secs}s`;
}

export function formatCountdownVi(diffMs: number): string {
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return `${days} ngày ${hrs} giờ`;
  if (hrs > 0) return `${hrs} giờ ${mins} phút`;
  return `${Math.max(1, mins)} phút`;
}

export function formatResetDateVi(nextResetAt: number): string {
  return new Date(nextResetAt).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export interface EngineResolution {
  engine: LegacyAzureEngineMode;
  reconciledQuota: AzureQuotaState;
  hasCredentials: boolean;
  remainingSeconds: number;
  resetCountdownVi: string;
  resetDateVi: string;
  reasonVi: string;
}

/**
 * Resolves whether to use strict Azure Speech or Free Web Speech:
 * - Reconciles billing cycle first (so passing reset time auto-restores Azure!)
 * - Switches automatically to Free when 5h quota exhausted or 429/403 encountered
 */
export function resolveActiveSpeechEngine(
  quota: AzureQuotaState,
  serverConfigured: boolean,
  nowMs: number = Date.now()
): EngineResolution {
  const reconciled = reconcileQuotaCycle(quota, nowMs);
  const hasCustom = Boolean(reconciled.customKey.trim() && reconciled.customRegion.trim());
  const hasCredentials = serverConfigured || hasCustom;
  const remainingSeconds = Math.max(0, reconciled.monthlyLimitSeconds - reconciled.usedSeconds);
  const resetCountdownVi = formatCountdownVi(reconciled.nextResetAt - nowMs);
  const resetDateVi = formatResetDateVi(reconciled.nextResetAt);

  if (reconciled.enginePreference === 'free_only') {
    return {
      engine: 'free',
      reconciledQuota: reconciled,
      hasCredentials,
      remainingSeconds,
      resetCountdownVi,
      resetDateVi,
      reasonVi: 'Đang chọn chế độ Free thủ công.',
    };
  }

  if (!hasCredentials) {
    return {
      engine: 'free',
      reconciledQuota: reconciled,
      hasCredentials: false,
      remainingSeconds,
      resetCountdownVi,
      resetDateVi,
      reasonVi: 'Chưa gắn Azure Key — đang chạy bộ chấm Free trên trình duyệt.',
    };
  }

  if (reconciled.exhaustedUntilReset || remainingSeconds <= 0) {
    return {
      engine: 'free',
      reconciledQuota: reconciled,
      hasCredentials: true,
      remainingSeconds: 0,
      resetCountdownVi,
      resetDateVi,
      reasonVi: `Đã dùng hết 5h Azure chu kỳ này. Tự động chuyển về Free và tự mở lại Azure sau ${resetCountdownVi} (${resetDateVi}).`,
    };
  }

  return {
    engine: 'azure',
    reconciledQuota: reconciled,
    hasCredentials: true,
    remainingSeconds,
    resetCountdownVi,
    resetDateVi,
    reasonVi: `Đang dùng Azure Khắt Khe (còn ${formatRemainingTimeVi(remainingSeconds)} / 5g).`,
  };
}
