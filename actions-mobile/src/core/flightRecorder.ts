export type FlightEventKind =
  | 'ui_tap'
  | 'screen_enter'
  | 'screen_exit'
  | 'backend_op'
  | 'notification'
  | 'workout_state'
  | 'network'
  | 'invariant'
  | 'error'
  | 'friction'
  | 'lifecycle';

export type FlightEvent = {
  id: number;
  at: string;
  ts: number;
  sessionId: string;
  kind: FlightEventKind;
  name: string;
  screen?: string;
  durationMs?: number;
  ok?: boolean;
  meta?: string;
};

export type FlightSummary = {
  sessionCount: number;
  totalEvents: number;
  firstAt: string | null;
  lastAt: string | null;
  screenDwell: { screen: string; visits: number; totalMs: number; avgMs: number }[];
  topControls: { control: string; taps: number }[];
  rageTaps: { control: string; count: number }[];
  quickUndos: number;
  backendOps: { op: string; calls: number; failures: number; avgMs: number; maxMs: number }[];
  slowBackendOps: number;
  failedBackendOps: number;
  invariantsFailed: { name: string; count: number; lastMeta?: string }[];
  notificationEvents: { name: string; count: number }[];
  networkOps: { name: string; calls: number; failures: number; avgMs: number }[];
  errorCount: number;
  recentErrors: { at: string; name: string; meta?: string }[];
};

const MAX_EVENTS = 1500;
const RAGE_TAP_WINDOW_MS = 1000;
const RAGE_TAP_THRESHOLD = 3;
const QUICK_UNDO_WINDOW_MS = 5000;
const SLOW_BACKEND_OP_MS = 200;

let events: FlightEvent[] = [];
let nextId = 1;
let sessionId = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
let activeScreen: { name: string; enteredAt: number } | null = null;
let lastCompletionAt: number | null = null;
const tapHistory = new Map<string, number[]>();
const lastInvariantState = new Map<string, boolean>();
let dirty = false;
let onDirtyCallback: (() => void) | null = null;

function cleanText(value?: string): string | undefined {
  if (!value) return undefined;
  return value.replaceAll(/[\r\n\t]+/g, ' ').trim().slice(0, 64) || undefined;
}

function safeMetadata(kind: FlightEventKind, value?: string): string | undefined {
  if (typeof value !== 'string') return undefined;
  switch (kind) {
    case 'backend_op': return /^(disk_full|sync_error|full|tiny)$/.test(value) ? value : undefined;
    case 'network': return /^(?:\d+ hits|fetch_error)$/.test(value) ? value : undefined;
    case 'invariant': return /^(?:expected=\d+ actual=\d+|active=\d+ quietRest=\d+ totalRest=\d+)$/.test(value) ? value : undefined;
    case 'workout_state': return /^\d+ exercises$/.test(value) ? value : undefined;
    case 'friction': return /^(?:(?:dock\.(?:tab\.(?:today|stats|goals|body|more)|quick_log)|today\.next_up\.(?:done|tiny)) \(3x\)|today_(?:row_uncheck|toast_undo))$/.test(value) ? value : undefined;
    default: return undefined;
  }
}

export function setFlightRecorderDirtyListener(listener: (() => void) | null) {
  onDirtyCallback = listener;
}

export function isFlightRecorderDirty(): boolean {
  return dirty;
}

export function markFlightRecorderFlushed() {
  dirty = false;
}

export function getFlightEvents(): FlightEvent[] {
  return events;
}

export function hydrateFlightEvents(saved: FlightEvent[]) {
  if (!Array.isArray(saved) || saved.length === 0) return;
  const valid = saved.filter(
    item =>
      item &&
      typeof item === 'object' &&
      typeof item.kind === 'string' &&
      typeof item.name === 'string' &&
      typeof item.ts === 'number' &&
      typeof item.at === 'string',
  );
  // Keep any events recorded before hydration completed, appended after saved history.
  const merged = [...valid.map(({ meta, ...item }) => {
    const safe = safeMetadata(item.kind, meta);
    return { ...item, ...(safe ? { meta: safe } : {}) };
  }), ...events].slice(-MAX_EVENTS);
  events = merged;
  const maxExisting = merged.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);
  nextId = Math.max(nextId, maxExisting + 1);
}

export function clearFlightEvents() {
  events = [];
  tapHistory.clear();
  lastInvariantState.clear();
  activeScreen = null;
  lastCompletionAt = null;
  dirty = true;
  onDirtyCallback?.();
}

export function resetFlightSessionForTests() {
  events = [];
  nextId = 1;
  sessionId = `s_test_${Math.random().toString(36).slice(2, 6)}`;
  activeScreen = null;
  lastCompletionAt = null;
  tapHistory.clear();
  lastInvariantState.clear();
  dirty = false;
}

export function recordFlightEvent(
  kind: FlightEventKind,
  name: string,
  options: { screen?: string; durationMs?: number; ok?: boolean; meta?: string; now?: number } = {},
): FlightEvent {
  const now = options.now ?? Date.now();
  const safeName = cleanText(name) ?? 'unnamed';
  const safeScreen = cleanText(options.screen ?? activeScreen?.name);
  const safeMeta = safeMetadata(kind, options.meta);
  const entry: FlightEvent = {
    id: nextId++,
    at: new Date(now).toISOString(),
    ts: now,
    sessionId,
    kind,
    name: safeName,
    ...(safeScreen ? { screen: safeScreen } : {}),
    ...(typeof options.durationMs === 'number' && Number.isFinite(options.durationMs)
      ? { durationMs: Math.max(0, Math.round(options.durationMs)) }
      : {}),
    ...(typeof options.ok === 'boolean' ? { ok: options.ok } : {}),
    ...(safeMeta ? { meta: safeMeta } : {}),
  };
  events.push(entry);
  if (events.length > MAX_EVENTS) events = events.slice(-MAX_EVENTS);
  dirty = true;
  onDirtyCallback?.();
  return entry;
}

export function trackScreenFocus(screen: string, now = Date.now()) {
  const safeScreen = cleanText(screen) ?? 'unknown';
  if (activeScreen && activeScreen.name === safeScreen) return;
  if (activeScreen) {
    recordFlightEvent('screen_exit', activeScreen.name, {
      screen: activeScreen.name,
      durationMs: Math.max(0, now - activeScreen.enteredAt),
      now,
    });
  }
  activeScreen = { name: safeScreen, enteredAt: now };
  recordFlightEvent('screen_enter', safeScreen, { screen: safeScreen, now });
}

export function recordUiTap(controlId: string, options: { screen?: string; now?: number } = {}) {
  const now = options.now ?? Date.now();
  const safeId = cleanText(controlId) ?? 'control';
  recordFlightEvent('ui_tap', safeId, { screen: options.screen, now });

  // Automatic rage-tap detector (3+ taps on same anonymous control within 1s).
  const history = (tapHistory.get(safeId) ?? []).filter(ts => now - ts <= RAGE_TAP_WINDOW_MS);
  history.push(now);
  tapHistory.set(safeId, history);
  if (history.length >= RAGE_TAP_THRESHOLD && history.length === RAGE_TAP_THRESHOLD) {
    recordFlightEvent('friction', 'rage_tap', {
      screen: options.screen,
      meta: `${safeId} (${history.length}x)`,
      ok: false,
      now,
    });
  }
}

export function recordCompletionSignal(now = Date.now()) {
  lastCompletionAt = now;
}

export function recordUndoSignal(source = 'undo', now = Date.now()) {
  if (lastCompletionAt !== null && now - lastCompletionAt <= QUICK_UNDO_WINDOW_MS) {
    recordFlightEvent('friction', 'quick_undo', {
      durationMs: Math.max(0, now - lastCompletionAt),
      meta: source,
      ok: false,
      now,
    });
  }
}

export function recordBackendOp(op: string, durationMs: number, ok: boolean, meta?: string, now = Date.now()) {
  recordFlightEvent('backend_op', op, { durationMs, ok, meta, now });
}

export function recordNetworkOp(name: string, durationMs: number, ok: boolean, meta?: string, now = Date.now()) {
  recordFlightEvent('network', name, { durationMs, ok, meta, now });
}

export function recordInvariantCheck(name: string, passed: boolean, meta?: string, now = Date.now()) {
  // Only log on first check, status transitions, or failures to keep ring buffer crisp.
  const prev = lastInvariantState.get(name);
  lastInvariantState.set(name, passed);
  if (prev === passed && passed) return;
  recordFlightEvent('invariant', name, { ok: passed, meta, now });
}

export function summarizeFlightLog(source: FlightEvent[] = events): FlightSummary {
  const sessions = new Set<string>();
  const screenMap = new Map<string, { visits: number; totalMs: number }>();
  const tapMap = new Map<string, number>();
  const rageMap = new Map<string, number>();
  const backendMap = new Map<string, { calls: number; failures: number; totalMs: number; maxMs: number }>();
  const invariantFailMap = new Map<string, { count: number; lastMeta?: string }>();
  const notifMap = new Map<string, number>();
  const networkMap = new Map<string, { calls: number; failures: number; totalMs: number }>();
  const recentErrors: { at: string; name: string; meta?: string }[] = [];
  let quickUndos = 0;
  let slowBackendOps = 0;
  let failedBackendOps = 0;
  let errorCount = 0;

  for (const event of source) {
    sessions.add(event.sessionId);
    if (event.kind === 'screen_enter') {
      const prev = screenMap.get(event.name) ?? { visits: 0, totalMs: 0 };
      prev.visits += 1;
      screenMap.set(event.name, prev);
    } else if (event.kind === 'screen_exit') {
      const prev = screenMap.get(event.name) ?? { visits: 0, totalMs: 0 };
      prev.totalMs += event.durationMs ?? 0;
      screenMap.set(event.name, prev);
    } else if (event.kind === 'ui_tap') {
      tapMap.set(event.name, (tapMap.get(event.name) ?? 0) + 1);
    } else if (event.kind === 'friction') {
      if (event.name === 'rage_tap') {
        const key = event.meta?.split(' (')[0] ?? event.name;
        rageMap.set(key, (rageMap.get(key) ?? 0) + 1);
      } else if (event.name === 'quick_undo') {
        quickUndos += 1;
      }
    } else if (event.kind === 'backend_op') {
      const ms = event.durationMs ?? 0;
      const prev = backendMap.get(event.name) ?? { calls: 0, failures: 0, totalMs: 0, maxMs: 0 };
      prev.calls += 1;
      if (event.ok === false) {
        prev.failures += 1;
        failedBackendOps += 1;
      }
      if (ms > SLOW_BACKEND_OP_MS) slowBackendOps += 1;
      prev.totalMs += ms;
      prev.maxMs = Math.max(prev.maxMs, ms);
      backendMap.set(event.name, prev);
    } else if (event.kind === 'invariant' && event.ok === false) {
      const prev = invariantFailMap.get(event.name) ?? { count: 0 };
      prev.count += 1;
      prev.lastMeta = event.meta;
      invariantFailMap.set(event.name, prev);
    } else if (event.kind === 'notification') {
      notifMap.set(event.name, (notifMap.get(event.name) ?? 0) + 1);
    } else if (event.kind === 'network') {
      const prev = networkMap.get(event.name) ?? { calls: 0, failures: 0, totalMs: 0 };
      prev.calls += 1;
      if (event.ok === false) prev.failures += 1;
      prev.totalMs += event.durationMs ?? 0;
      networkMap.set(event.name, prev);
    } else if (event.kind === 'error') {
      errorCount += 1;
      recentErrors.push({ at: event.at, name: event.name, ...(event.meta ? { meta: event.meta } : {}) });
    }
  }

  return {
    sessionCount: sessions.size,
    totalEvents: source.length,
    firstAt: source[0]?.at ?? null,
    lastAt: source[source.length - 1]?.at ?? null,
    screenDwell: [...screenMap.entries()]
      .map(([screen, stat]) => ({
        screen,
        visits: stat.visits,
        totalMs: stat.totalMs,
        avgMs: stat.visits > 0 ? Math.round(stat.totalMs / stat.visits) : 0,
      }))
      .sort((a, b) => b.totalMs - a.totalMs),
    topControls: [...tapMap.entries()]
      .map(([control, taps]) => ({ control, taps }))
      .sort((a, b) => b.taps - a.taps)
      .slice(0, 15),
    rageTaps: [...rageMap.entries()]
      .map(([control, count]) => ({ control, count }))
      .sort((a, b) => b.count - a.count),
    quickUndos,
    backendOps: [...backendMap.entries()]
      .map(([op, stat]) => ({
        op,
        calls: stat.calls,
        failures: stat.failures,
        avgMs: stat.calls > 0 ? Math.round(stat.totalMs / stat.calls) : 0,
        maxMs: stat.maxMs,
      }))
      .sort((a, b) => b.calls - a.calls),
    slowBackendOps,
    failedBackendOps,
    invariantsFailed: [...invariantFailMap.entries()].map(([name, stat]) => ({
      name,
      count: stat.count,
      ...(stat.lastMeta ? { lastMeta: stat.lastMeta } : {}),
    })),
    notificationEvents: [...notifMap.entries()].map(([name, count]) => ({ name, count })),
    networkOps: [...networkMap.entries()].map(([name, stat]) => ({
      name,
      calls: stat.calls,
      failures: stat.failures,
      avgMs: stat.calls > 0 ? Math.round(stat.totalMs / stat.calls) : 0,
    })),
    errorCount,
    recentErrors: recentErrors.slice(-10),
  };
}
