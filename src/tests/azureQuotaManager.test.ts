import { describe, expect, it } from 'vitest';
import {
  AZURE_FREE_LIMIT_SECONDS,
  computeCycleWindow,
  createInitialAzureQuotaState,
  markAzureExhaustedByServer,
  reconcileQuotaCycle,
  recordAzureUsage,
  resolveActiveSpeechEngine,
} from '../modules/speech/azureQuotaManager';

describe('azureQuotaManager (5h monthly limit, failover to free, auto-reset)', () => {
  it('uses Azure when credentials exist and remaining quota > 0', () => {
    const t0 = Date.UTC(2026, 11, 13, 10, 0, 0);
    const quota = {
      ...createInitialAzureQuotaState(t0),
      customKey: 'test-key',
      customRegion: 'southeastasia',
    };
    const res = resolveActiveSpeechEngine(quota, false, t0);
    expect(res.engine).toBe('azure');
    expect(res.remainingSeconds).toBe(AZURE_FREE_LIMIT_SECONDS);
  });

  it('automatically switches to Free once 5 hours (18,000s) are consumed', () => {
    const t0 = Date.UTC(2026, 11, 13, 10, 0, 0);
    let quota = {
      ...createInitialAzureQuotaState(t0),
      customKey: 'test-key',
      customRegion: 'southeastasia',
    };

    quota = recordAzureUsage(quota, 17998, t0);
    expect(resolveActiveSpeechEngine(quota, false, t0).engine).toBe('azure');

    quota = recordAzureUsage(quota, 5, t0);
    expect(quota.usedSeconds).toBe(18000);
    expect(quota.exhaustedUntilReset).toBe(true);
    expect(quota.exhaustedReason).toBe('local_5h_cap');

    const res = resolveActiveSpeechEngine(quota, false, t0);
    expect(res.engine).toBe('free');
    expect(res.remainingSeconds).toBe(0);
  });

  it('automatically switches to Free on HTTP 429/403 from Azure', () => {
    const t0 = Date.UTC(2026, 11, 13, 10, 0, 0);
    let quota = createInitialAzureQuotaState(t0);
    quota = markAzureExhaustedByServer(quota, t0);
    const res = resolveActiveSpeechEngine(quota, true, t0);
    expect(res.engine).toBe('free');
    expect(res.reconciledQuota.exhaustedReason).toBe('azure_quota_http');
  });

  it('automatically resets quota and switches back to Azure when nextResetAt arrives', () => {
    const t0 = Date.UTC(2026, 11, 13, 10, 0, 0);
    let quota = createInitialAzureQuotaState(t0);
    quota = recordAzureUsage(quota, 18000, t0);
    expect(resolveActiveSpeechEngine(quota, true, t0).engine).toBe('free');

    // Advance 1 month past nextResetAt (Jan 13, 2027 00:01 UTC)
    const afterReset = Date.UTC(2027, 0, 13, 0, 1, 0);
    const res = resolveActiveSpeechEngine(quota, true, afterReset);
    expect(res.engine).toBe('azure');
    expect(res.remainingSeconds).toBe(AZURE_FREE_LIMIT_SECONDS);
    expect(res.reconciledQuota.usedSeconds).toBe(0);
    expect(res.reconciledQuota.exhaustedUntilReset).toBe(false);
  });

  it('clamps month-end anchor dates cleanly (e.g. Jan 31 -> Feb 28)', () => {
    const { nextResetAt } = computeCycleWindow('2026-01-31', Date.UTC(2026, 1, 10, 0, 0, 0));
    const d = new Date(nextResetAt);
    expect(d.getUTCFullYear()).toBe(2026);
    expect(d.getUTCMonth()).toBe(1); // Feb
    expect(d.getUTCDate()).toBe(28);
  });

  it('reconcileQuotaCycle preserves usage within the same cycle', () => {
    const t0 = Date.UTC(2026, 11, 13, 10, 0, 0);
    let quota = createInitialAzureQuotaState(t0);
    quota = recordAzureUsage(quota, 120, t0);
    const laterSameCycle = Date.UTC(2026, 11, 20, 12, 0, 0);
    const reconciled = reconcileQuotaCycle(quota, laterSameCycle);
    expect(reconciled.usedSeconds).toBe(120);
  });
});
