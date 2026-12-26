import { beforeEach, describe, expect, it } from 'vitest';
import {
  getFlightEvents,
  hydrateFlightEvents,
  recordFlightEvent,
  recordBackendOp,
  recordCompletionSignal,
  recordInvariantCheck,
  recordNetworkOp,
  recordUiTap,
  recordUndoSignal,
  resetFlightSessionForTests,
  summarizeFlightLog,
  trackScreenFocus,
} from './flightRecorder';

describe('flightRecorder', () => {
  beforeEach(() => {
    resetFlightSessionForTests();
  });

  it('tracks screen dwell times across focus transitions', () => {
    trackScreenFocus('today', 1000);
    trackScreenFocus('body', 6000);
    trackScreenFocus('stats', 11000);

    const summary = summarizeFlightLog();
    expect(summary.screenDwell).toEqual([
      { screen: 'today', visits: 1, totalMs: 5000, avgMs: 5000 },
      { screen: 'body', visits: 1, totalMs: 5000, avgMs: 5000 },
      { screen: 'stats', visits: 1, totalMs: 0, avgMs: 0 },
    ]);
  });

  it('detects rage taps (3+ taps on same control within 1s)', () => {
    recordUiTap('today.next_up.done', { now: 1000 });
    recordUiTap('today.next_up.done', { now: 1200 });
    recordUiTap('today.next_up.done', { now: 1450 });

    const summary = summarizeFlightLog();
    expect(summary.topControls).toEqual([{ control: 'today.next_up.done', taps: 3 }]);
    expect(summary.rageTaps).toEqual([{ control: 'today.next_up.done', count: 1 }]);
  });

  it('detects quick undos within 5s of completion', () => {
    recordCompletionSignal(2000);
    recordUndoSignal('today_toast', 4200);
    recordUndoSignal('today_toast', 12000);

    const summary = summarizeFlightLog();
    expect(summary.quickUndos).toBe(1);
  });

  it('aggregates backend failures, slow ops, network calls, and invariants', () => {
    recordBackendOp('sync_reminders', 280, true);
    recordBackendOp('save_workout', 40, false, 'disk_full');
    recordNetworkOp('open_food_facts', 520, true);
    recordInvariantCheck('triad_sum', true);
    recordInvariantCheck('triad_sum', true); // deduped while healthy
    recordInvariantCheck('triad_sum', false, 'expected=40 actual=24');

    const summary = summarizeFlightLog();
    expect(summary.slowBackendOps).toBe(1);
    expect(summary.failedBackendOps).toBe(1);
    expect(summary.networkOps).toEqual([{ name: 'open_food_facts', calls: 1, failures: 0, avgMs: 520 }]);
    expect(summary.invariantsFailed).toEqual([{ name: 'triad_sum', count: 1, lastMeta: 'expected=40 actual=24' }]);
    // Second consecutive passing invariant should have been deduplicated.
    expect(getFlightEvents().filter(e => e.kind === 'invariant')).toHaveLength(2);
  });

  it('clamps the ring buffer to 1500 events and sanitizes control characters', () => {
    for (let i = 0; i < 1600; i += 1) {
      recordUiTap(`btn_${i}\nline`, { now: 1000 + i });
    }
    const all = getFlightEvents();
    expect(all.length).toBe(1500);
    expect(all[0]?.name.includes('\n')).toBe(false);
  });

  it('drops raw error and network payloads from new and restored events', () => {
    const privateText = 'private-title-123 with body measurements';
    const event = recordFlightEvent('error', 'error_boundary', { meta: privateText, ok: false });
    recordNetworkOp('open_food_facts', 50, false, privateText);
    hydrateFlightEvents([{ ...event, meta: privateText }]);
    expect(getFlightEvents().every(item => item.meta === undefined)).toBe(true);
    expect(JSON.stringify(summarizeFlightLog())).not.toContain(privateText);
  });
});
