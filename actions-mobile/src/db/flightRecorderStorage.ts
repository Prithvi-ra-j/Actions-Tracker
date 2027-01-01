import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import {
  clearFlightEvents,
  FlightEvent,
  getFlightEvents,
  hydrateFlightEvents,
  isFlightRecorderDirty,
  markFlightRecorderFlushed,
  setFlightRecorderDirtyListener,
  summarizeFlightLog,
} from '../core/flightRecorder';
import { settingsRepository } from './launchRepositories';

const STORAGE_KEY = 'diagnosticFlightLog';
const FLUSH_DEBOUNCE_MS = 5000;

let hydrated = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushing: Promise<void> | null = null;
let wiping = false;
let wipeRevision = 0;

function scheduleFlush() {
  if (flushTimer || wiping) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushFlightLog();
  }, FLUSH_DEBOUNCE_MS);
}

export async function initFlightLog(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  setFlightRecorderDirtyListener(scheduleFlush);
  const revision = wipeRevision;
  try {
    const record = await settingsRepository.getById(STORAGE_KEY);
    if (revision === wipeRevision && Array.isArray(record?.value)) {
      hydrateFlightEvents(record.value as FlightEvent[]);
    }
  } catch {
    // Non-critical diagnostic store must never block app launch.
  }
}

export async function flushFlightLog(): Promise<void> {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (wiping) return;
  if (flushing) await flushing;
  if (wiping || !isFlightRecorderDirty()) return;
  markFlightRecorderFlushed();
  const toSave = [...getFlightEvents()];
  const write = settingsRepository.update({ id: STORAGE_KEY, key: STORAGE_KEY, value: toSave }, { notify: false })
    .then(() => undefined, () => undefined);
  flushing = write;
  await write;
  if (flushing === write) flushing = null;
}

export async function wipeFlightLog(): Promise<void> {
  wiping = true;
  wipeRevision++;
  try {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = null;
    if (flushing) await flushing;
    clearFlightEvents();
    markFlightRecorderFlushed();
    await settingsRepository.delete(STORAGE_KEY);
  } finally {
    wiping = false;
  }
}

export async function shareDiagnosticBundle(extra?: { demoMode?: boolean }): Promise<void> {
  await flushFlightLog();
  const events = getFlightEvents();
  const summary = summarizeFlightLog(events);
  const version = Constants.expoConfig?.version ?? 'unknown';
  const build = Constants.expoConfig?.android?.versionCode ?? Constants.expoConfig?.ios?.buildNumber ?? 'dev';
  const payload = {
    schema: 'actions-diagnostic-flight-log/v1',
    exportedAt: new Date().toISOString(),
    app: {
      version,
      build,
      platform: Platform.OS,
      osVersion: String(Platform.Version),
      demoMode: Boolean(extra?.demoMode),
    },
    privacyNote: 'Anonymous event keys, screen dwell times, backend trigger timings, and invariant pass/fail statuses only. Zero habit titles, notes, or meal content.',
    summary,
    events,
  };
  const uri = `${FileSystem.documentDirectory}actions-diagnostic-log.json`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(payload, null, 2));
  await Sharing.shareAsync(uri, {
    mimeType: 'application/json',
    dialogTitle: 'Share Actions diagnostic report',
  });
}
