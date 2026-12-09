import { computeGrowthOverview } from '../core/baselineEngine';
import { localDateStr } from '../core/dateHelpers';
import { computeEvidenceScores } from '../core/evidenceScores';
import {
  factsRepository,
  booksRepository,
  goalsRepository,
  gymSessionsRepository,
  habitsRepository,
  logsRepository,
  learningsRepository,
  occurrencesRepository,
  settingsRepository,
} from './launchRepositories';

export type GrowthOverview = ReturnType<typeof computeGrowthOverview> & { scores: Record<string, number | null> };

export async function loadGrowthOverview(today = localDateStr()): Promise<GrowthOverview> {
  const [habits, occurrences, logs, facts, goals, settings, sessions, learnings, books] = await Promise.all([
    habitsRepository.getAll(), occurrencesRepository.getAll(), logsRepository.getAll(), factsRepository.getAll(),
    goalsRepository.getAll(), settingsRepository.getAll(), gymSessionsRepository.getAll(), learningsRepository.getAll(), booksRepository.getAll(),
  ]);
  const calibration: Record<string, unknown> = {};
  const restDays: string[] = [];
  let restDay: string | null = null;
  for (const setting of settings) {
    if (setting.key === 'restDay' && typeof setting.value === 'string') restDay = setting.value;
    if (setting.key.startsWith('restDay:') && (setting.value === true || setting.value === 'true')) restDays.push(setting.key.slice('restDay:'.length));
    if (setting.key.startsWith('calibration:') && setting.value) {
      const control = typeof setting.value === 'string' ? JSON.parse(setting.value) : setting.value;
      if (!control || typeof control !== 'object' || !Array.isArray(control.pauses)) throw new Error('Invalid calibration settings');
      calibration[setting.key.slice('calibration:'.length)] = control;
    }
  }
  const loggedSessionIds = new Set(logs.filter(log => log.type === 'gym_session' && typeof log.sessionId === 'string').map(log => log.sessionId));
  const workoutLogs = sessions.filter(session => typeof session.date === 'string' && !loggedSessionIds.has(session.id)).map(session => ({
    id: `session_${session.id}`,
    date: session.date,
    axis: 'body',
    type: 'gym_session',
    meta: { supportingFactIds: Array.isArray(session.supportingFactIds) ? session.supportingFactIds : [] },
  }));
  const overview = computeGrowthOverview({ habits, occurrences, logs: [...logs, ...workoutLogs], facts, goals, restDay, restDays, calibration, today, startedOn: null });
  const end = today === localDateStr() ? new Date() : new Date(`${today}T23:59:59.999`);
  const start = new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
  const scores = computeEvidenceScores({ habits, occurrences, facts, learnings, books, restDays: restDay ? [...restDays, restDay] : restDays, attributes: overview.attributes, period: { start: start.toISOString(), end: end.toISOString() } });
  return { ...overview, scores };
}