import { describe, expect, it } from 'vitest';
import {
  computePacificDayWindow,
  createInitialGeminiQuotaState,
  DEFAULT_GEMINI_DAILY_LIMIT,
  markGeminiDailyExhausted,
  markGeminiRpmCooldown,
  recordGeminiUsage,
  resolveActiveSpeechEngine,
} from '../modules/speech/geminiQuotaManager';

describe('geminiQuotaManager (daily PT midnight reset, RPM cooldown, auto-failover)', () => {
  it('uses Gemini when credentials exist and quota is available', () => {
    const t0 = Date.UTC(2026, 11, 13, 15, 0, 0);
    const quota = {
      ...createInitialGeminiQuotaState(t0),
      customKey: 'AIzaTestKey123',
    };
    const res = resolveActiveSpeechEngine(quota, false, t0);
    expect(res.engine).toBe('gemini');
    expect(res.remainingRequests).toBe(DEFAULT_GEMINI_DAILY_LIMIT);
  });

  it('automatically falls back to Free when daily limit is reached, and resets at next PT midnight', () => {
    // Dec 13, 2026 16:00 UTC = Dec 13, 2026 08:00 PST (UTC-8)
    const t0 = Date.UTC(2026, 11, 13, 16, 0, 0);
    let quota = {
      ...createInitialGeminiQuotaState(t0),
      dailyRequestLimit: 2,
    };

    quota = recordGeminiUsage(quota, 3, t0);
    expect(resolveActiveSpeechEngine(quota, true, t0).engine).toBe('gemini');

    quota = recordGeminiUsage(quota, 4, t0);
    expect(quota.dailyExhausted).toBe(true);
    expect(resolveActiveSpeechEngine(quota, true, t0).engine).toBe('free');

    // Dec 14, 2026 08:05 UTC = Dec 14, 2026 00:05 PST -> past midnight PT!
    const afterPtMidnight = Date.UTC(2026, 11, 14, 8, 5, 0);
    const recovered = resolveActiveSpeechEngine(quota, true, afterPtMidnight);
    expect(recovered.engine).toBe('gemini');
    expect(recovered.reconciledQuota.usedRequestsToday).toBe(0);
    expect(recovered.reconciledQuota.dailyExhausted).toBe(false);
  });

  it('handles 60s RPM cooldown and automatically switches back to Gemini once expired', () => {
    const t0 = Date.UTC(2026, 11, 13, 16, 0, 0);
    let quota = createInitialGeminiQuotaState(t0);
    quota = markGeminiRpmCooldown(quota, 60, t0);

    const duringCooldown = resolveActiveSpeechEngine(quota, true, t0 + 15_000);
    expect(duringCooldown.engine).toBe('free');
    expect(duringCooldown.isRpmCooldown).toBe(true);
    expect(duringCooldown.rpmRemainingSec).toBe(45);

    const afterCooldown = resolveActiveSpeechEngine(quota, true, t0 + 61_000);
    expect(afterCooldown.engine).toBe('gemini');
    expect(afterCooldown.isRpmCooldown).toBe(false);
  });

  it('handles HTTP 429 daily exhaustion until PT midnight', () => {
    const t0 = Date.UTC(2026, 11, 13, 16, 0, 0);
    let quota = createInitialGeminiQuotaState(t0);
    quota = markGeminiDailyExhausted(quota, t0);
    expect(resolveActiveSpeechEngine(quota, true, t0).engine).toBe('free');

    // Still same PT day at Dec 14 07:50 UTC (Dec 13 23:50 PST) -> still Free
    expect(resolveActiveSpeechEngine(quota, true, Date.UTC(2026, 11, 14, 7, 50, 0)).engine).toBe(
      'free'
    );
    // Dec 14 08:01 UTC (Dec 14 00:01 PST) -> back to Gemini
    expect(resolveActiveSpeechEngine(quota, true, Date.UTC(2026, 11, 14, 8, 1, 0)).engine).toBe(
      'gemini'
    );
  });

  it('handles PDT (summer daylight saving UTC-7) midnight accurately', () => {
    // July 10, 2026 12:00 UTC = July 10, 2026 05:00 PDT
    const summerMs = Date.UTC(2026, 6, 10, 12, 0, 0);
    const win = computePacificDayWindow(summerMs);
    expect(win.ptDateKey).toBe('2026-07-10');
    // July 11 00:00 PDT = July 11 07:00 UTC
    expect(win.nextResetAt).toBe(Date.UTC(2026, 6, 11, 7, 0, 0));
  });
});
