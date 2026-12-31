import type { SQLiteDatabase } from 'expo-sqlite';
import { addDays, localDateStr, subtractDays } from '../core/dateHelpers';
import { notifyActivityChanged } from '../core/dataEvents';
import { isActionDue } from '../core/occurrenceEngine';
import { goalActionRelation, dimensionsRepository, observationsRepository } from './goalPlanning';
import type { Dimension, GoalObservation } from './goalPlanning';
import type { OnboardingDraft } from './onboardingCommit';
import {
  appMetaRepository,
  axisConfigRepository,
  booksRepository,
  evidenceRepository,
  factsRepository,
  goalsRepository,
  gymSessionsRepository,
  habitsRepository,
  learningsRepository,
  logsRepository,
  relationsRepository,
  settingsRepository,
  occurrencesRepository,
} from './launchRepositories';
import type { GoalRecord, HabitRecord, LearningRecord, OccurrenceRecord, SettingRecord } from './launchRepositories';
import type { DocumentRecord } from './repositories';
import { routinesRepository } from './routinePlanning';
import type { Routine } from './routinePlanning';
import { LAUNCH_STORES } from './schema';
import { DEMO_DB_NAME, setActiveDatabase } from './sqlite';
import type { FoodEntry, WorkoutEntry } from './bodyTracking';

export type QaPersonaId =
  | 'fresh'
  | 'student'
  | 'shift_worker'
  | 'power_user'
  | 'minimalist'
  | 'hinglish_edges'
  | 'legacy';

export type QaPersonaMeta = {
  id: QaPersonaId;
  label: string;
  summary: string;
  focus: string;
  onboardingDraft: OnboardingDraft;
};

export const QA_PERSONA_KEY = 'qaPersona';

export const QA_PERSONAS: readonly QaPersonaMeta[] = [
  {
    id: 'fresh',
    label: 'Fresh start (Onboarding)',
    summary: 'Empty demo database with onboarding not completed yet.',
    focus: 'Tests onboarding, draft save, first action, arrival note, and empty tabs.',
    onboardingDraft: { mode: 'goal', goal: '', why: '', routine: '', action: '', repeat: false, reminder: false },
  },
  {
    id: 'student',
    label: 'Exam prep student',
    summary: 'Non-fitness study, reading, MCQs, water, sleep, and a night routine.',
    focus: 'Tests quantity, duration, book reading, hydration, sleep proofs, and custom windows.',
    onboardingDraft: { mode: 'goal', goal: 'Clear Prelims mock series above 115', why: 'Steady revision beats last-month panic.', routine: '', action: 'Solve 30 MCQs', repeat: true, reminder: true },
  },
  {
    id: 'shift_worker',
    label: 'Shift worker',
    summary: 'One-off tasks, weekly quota, schedule revision, tiny wins, skips, and rest days.',
    focus: 'Tests grace window, unrecorded days, schedule revisions, and hidden nutrition numbers.',
    onboardingDraft: { mode: 'routine', goal: '', why: '', routine: 'Post-shift Reset', action: 'Sunlight walk 15 min', repeat: true, reminder: false },
  },
  {
    id: 'power_user',
    label: 'Power user (stress)',
    summary: '18 active habits, 4 routines, shared actions across goals, long names, and 35 days history.',
    focus: 'Tests FlashList scroll, shared goal counting, wrapping, Unicode, and proof regex precedence.',
    onboardingDraft: { mode: 'goal', goal: 'Read 12 non-fiction books this year', why: '', routine: '', action: 'Read 20 min before sleep', repeat: true, reminder: true },
  },
  {
    id: 'minimalist',
    label: 'Minimalist / low energy',
    summary: '2 habits, 1 paused, 1 archived, rest day today, and zero workouts or meals.',
    focus: 'Tests simple check-ins, sparse Today, rest-day layout, and empty Vitality/Progress states.',
    onboardingDraft: { mode: 'goal', goal: 'Protect quiet evenings', why: '', routine: '', action: 'No doomscrolling after 10 PM', repeat: false, reminder: false },
  },
  {
    id: 'hinglish_edges',
    label: 'Hinglish & edge cases',
    summary: 'Mixed Hinglish/English names, missing cues/tiny fallbacks, and meal names.',
    focus: 'Tests proof detection, quick-log matching, missing optional fields, and Hinglish text.',
    onboardingDraft: { mode: 'routine', goal: '', why: '', routine: 'Subah routine', action: 'Subah 2 glass paani', repeat: true, reminder: true },
  },
  {
    id: 'legacy',
    label: 'Legacy / migrated',
    summary: 'Older habits with blank domain, retired dimension IDs, and no schedule revisions.',
    focus: 'Tests backward compatibility, archived dimension labels, and missing reminder times.',
    onboardingDraft: { mode: 'goal', goal: 'Ship weekend mini project', why: '', routine: '', action: 'Tidy workspace', repeat: true, reminder: false },
  },
] as const;

export type QaPersonaDataset = {
  personaId: QaPersonaId;
  appMeta: DocumentRecord[];
  axisConfig: DocumentRecord[];
  settings: SettingRecord[];
  dimensions: Dimension[];
  goals: GoalRecord[];
  goalObservations: GoalObservation[];
  habits: HabitRecord[];
  occurrences: OccurrenceRecord[];
  routines: Routine[];
  relations: DocumentRecord[];
  learnings: LearningRecord[];
  books: DocumentRecord[];
  logs: DocumentRecord[];
  evidence: DocumentRecord[];
  facts: DocumentRecord[];
  gymSessions: WorkoutEntry[];
};

function isoAt(date: string, hour: number, minute = 0) {
  return `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`;
}

function emptyDataset(personaId: QaPersonaId): QaPersonaDataset {
  return {
    personaId,
    appMeta: [],
    axisConfig: [],
    settings: [],
    dimensions: [],
    goals: [],
    goalObservations: [],
    habits: [],
    occurrences: [],
    routines: [],
    relations: [],
    learnings: [],
    books: [],
    logs: [],
    evidence: [],
    facts: [],
    gymSessions: [],
  };
}

function baseOnboarded(dataset: QaPersonaDataset, today: string, identityLine: string) {
  dataset.appMeta.push(
    { id: 'onboarded', key: 'onboarded', value: true },
    { id: 'onboardedAt', key: 'onboardedAt', value: isoAt(subtractDays(today, 30), 8) },
    { id: QA_PERSONA_KEY, key: QA_PERSONA_KEY, value: dataset.personaId },
  );
  for (const key of ['body', 'knowledge', 'strategy']) {
    dataset.axisConfig.push({ id: `axis_${key}`, key, enabled: true });
  }
  dataset.settings.push({ id: 'identityLine', key: 'identityLine', value: identityLine });
}

function buildStudent(today: string): QaPersonaDataset {
  const ds = emptyDataset('student');
  baseOnboarded(ds, today, 'studies in calm blocks and protects sleep');

  ds.dimensions.push(
    { id: 'dim_exam', label: 'Exam Prep' },
    { id: 'dim_health', label: 'Energy & Sleep' },
    { id: 'dim_calm', label: 'Focus' },
  );

  ds.books.push({
    id: 'qa_book_polity',
    title: 'Indian Polity',
    author: 'M. Laxmikanth',
    status: 'active',
    currentPage: 142,
    totalPages: 680,
    updatedAt: isoAt(subtractDays(today, 1), 22),
  });

  ds.goals.push(
    {
      id: 'qa_student_goal_prelims',
      title: 'Clear Prelims mock series above 115',
      domain: 'knowledge',
      dimensionIds: ['dim_exam'],
      status: 'active',
      why: 'Steady revision beats last-month panic.',
      desiredOutcome: 'Score 115+ on three consecutive full-length mocks.',
      outcomeMetric: { unit: 'marks', baseline: 78, target: 115 },
      targets: [
        { id: 'qsg_1', text: 'Finish Polity chapters 1–20', completed: true, completedOn: subtractDays(today, 5), completedAxis: 'knowledge' },
        { id: 'qsg_2', text: 'Complete 10 sectional tests', completed: false },
      ],
    },
    {
      id: 'qa_student_goal_sleep',
      title: 'Protect a 7-hour sleep window',
      domain: 'body',
      dimensionIds: ['dim_health'],
      status: 'active',
      why: 'Memory consolidation fails on 4-hour nights.',
      targets: [{ id: 'qsg_3', text: 'Sleep 7 hours on 5 straight weekdays', completed: false }],
    },
  );

  ds.goalObservations.push(
    { id: 'qa_obs_mock_1', goalId: 'qa_student_goal_prelims', localDate: subtractDays(today, 13), recordedAt: isoAt(subtractDays(today, 13), 18), text: 'Diagnostic mock #1', value: 78, unit: 'marks', source: 'self_reported' },
    { id: 'qa_obs_mock_2', goalId: 'qa_student_goal_prelims', localDate: subtractDays(today, 6), recordedAt: isoAt(subtractDays(today, 6), 18), text: 'Mock #2 after Polity revision', value: 92, unit: 'marks', source: 'self_reported' },
    { id: 'qa_obs_mock_3', goalId: 'qa_student_goal_prelims', localDate: subtractDays(today, 1), recordedAt: isoAt(subtractDays(today, 1), 18), text: 'Mock #3 (still weak on Economy)', value: 98, unit: 'marks', source: 'self_reported' },
  );

  const created = subtractDays(today, 14);
  const habits: HabitRecord[] = [
    { id: 'qa_st_mcq', name: 'Solve 30 MCQs', domain: 'knowledge', dimensionIds: ['dim_exam'], status: 'active', frequency: { type: 'weekly', days: [1, 2, 3, 4, 5] }, cue: 'After morning chai', tinyVersion: 'Solve 5 MCQs', reminderEnabled: true, reminderTime: '07:30', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_st_anki', name: 'Revise Anki 25 min', domain: 'knowledge', dimensionIds: ['dim_exam', 'dim_calm'], status: 'active', frequency: { type: 'daily' }, cue: 'Before opening YouTube', tinyVersion: 'Clear 10 due cards', reminderEnabled: true, reminderTime: '09:00', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_st_read', name: 'Read 25 pages of Polity', domain: 'knowledge', dimensionIds: ['dim_exam'], status: 'active', frequency: { type: 'daily' }, cue: 'At the study desk at 9 PM', tinyVersion: 'Read 5 pages', reminderEnabled: true, reminderTime: '21:15', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_st_deep', name: 'Deep study 2 hrs', domain: 'strategy', dimensionIds: ['dim_calm', 'dim_exam'], status: 'active', frequency: { type: 'weekly', days: [0, 6] }, cue: 'Phone in another room', tinyVersion: 'One 25-min block', reminderEnabled: false, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_st_water', name: 'Drink 2.5 L water', domain: 'body', dimensionIds: ['dim_health'], status: 'active', frequency: { type: 'daily' }, cue: 'Keep steel bottle beside laptop', tinyVersion: '1 full glass right now', reminderEnabled: false, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_st_sleep', name: 'Sleep 7 h', domain: 'body', dimensionIds: ['dim_health'], status: 'active', frequency: { type: 'daily' }, cue: 'Lights off by 11:30 PM', tinyVersion: 'In bed with phone charging away', reminderEnabled: true, reminderTime: '23:00', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_st_old', name: 'Write essay outline', domain: 'knowledge', dimensionIds: ['dim_exam'], status: 'paused', frequency: { type: 'weekly', days: [0] }, cue: 'Sunday afternoon', tinyVersion: 'Draft 3 bullet points', inactivePeriods: [{ from: subtractDays(today, 4) }], createdAt: isoAt(created, 7), createdLocalDate: created },
  ];
  ds.habits.push(...habits);

  ds.relations.push(
    goalActionRelation('qa_student_goal_prelims', 'qa_st_mcq'),
    goalActionRelation('qa_student_goal_prelims', 'qa_st_read'),
    goalActionRelation('qa_student_goal_sleep', 'qa_st_sleep'),
  );

  ds.routines.push(
    { id: 'qa_rt_st_morning', title: 'Morning Desk', actionIds: ['qa_st_mcq', 'qa_st_anki'], timeWindow: 'morning', status: 'active' },
    { id: 'qa_rt_st_night', title: 'Night Revision', actionIds: ['qa_st_read', 'qa_st_sleep'], optionalActionIds: ['qa_st_sleep'], timeWindow: 'custom', customWindowLabel: 'Late desk', windowStart: '21:00', windowEnd: '23:00', status: 'active' },
  );

  ds.learnings.push(
    { id: 'qa_st_l1', title: 'Spaced repetition intervals', topic: 'Study', status: 'active', practiceCount: 6, lastPracticedAt: isoAt(subtractDays(today, 1), 10) },
    { id: 'qa_st_l2', title: 'Active recall vs rereading', topic: 'Memory', status: 'active', practiceCount: 3, lastPracticedAt: isoAt(subtractDays(today, 3), 21) },
  );

  for (let daysAgo = 13; daysAgo >= 0; daysAgo--) {
    const date = subtractDays(today, daysAgo);
    for (const [idx, habit] of habits.entries()) {
      if (habit.status !== 'active') continue;
      if (!isActionDue(habit, date)) continue;
      const status: OccurrenceRecord['status'] = daysAgo === 0
        ? (idx === 1 ? 'completed' : 'expected')
        : daysAgo === 1 && idx === 2
          ? 'expected'
          : (daysAgo + idx) % 6 === 0
            ? 'unknown'
            : 'completed';
      const tiny = status === 'completed' && daysAgo > 0 && (daysAgo + idx) % 4 === 0;
      ds.occurrences.push({
        id: `qa_occ_${habit.id}_${date}`,
        habitId: habit.id,
        scheduledFor: date,
        status,
        completedAt: status === 'completed' ? isoAt(date, 8 + idx, 10) : null,
        ...(status === 'completed' ? { completionVersion: tiny ? 'tiny' : 'full', completionVersionText: tiny ? habit.tinyVersion ?? null : null } : {}),
        attribution: { primary: habit.domain },
      });
    }
    ds.logs.push(
      { id: `qa_st_water_log_${date}`, date, axis: 'body', type: 'water', amount: 2000 + (daysAgo % 3) * 250, unit: 'ml', createdAt: isoAt(date, 20) },
      { id: `qa_st_sleep_log_${date}`, date, axis: 'body', type: 'sleep', amount: 6.5 + (daysAgo % 3) * 0.5, unit: 'hours', createdAt: isoAt(date, 7) },
    );
  }
  return ds;
}

function buildShiftWorker(today: string): QaPersonaDataset {
  const ds = emptyDataset('shift_worker');
  baseOnboarded(ds, today, 'keeps momentum through rotating shifts');
  ds.settings.push({ id: 'bodyHideNutritionNumbers', key: 'bodyHideNutritionNumbers', value: true });
  ds.settings.push({ id: 'quietHours', key: 'quietHours', value: { start: '09:00', end: '16:00' } });

  ds.dimensions.push(
    { id: 'dim_shift_rest', label: 'Recovery' },
    { id: 'dim_life_admin', label: 'Life Admin' },
  );

  const created = subtractDays(today, 21);
  const revisionDay = subtractDays(today, 7);
  const restDates = new Set([subtractDays(today, 3), subtractDays(today, 10), subtractDays(today, 16)]);
  for (const date of restDates) {
    ds.settings.push({ id: `restDay:${date}`, key: `restDay:${date}`, value: true });
  }

  const habits: HabitRecord[] = [
    {
      id: 'qa_sw_mobility',
      name: 'Mobility reset 15 min',
      domain: 'body',
      dimensionIds: ['dim_shift_rest'],
      status: 'active',
      frequency: { type: 'weekly', days: [2, 4] },
      scheduleRevisions: [
        { effectiveOn: created, frequency: { type: 'weekly', days: [1, 3, 5] } },
        { effectiveOn: revisionDay, frequency: { type: 'weekly', days: [2, 4] } },
      ],
      cue: 'Right after getting home from shift',
      tinyVersion: '2-min shoulder & hip circles',
      reminderEnabled: false,
      createdAt: isoAt(created, 6),
      createdLocalDate: created,
    },
    {
      id: 'qa_sw_journal',
      name: 'Brain dump 5 min',
      domain: 'strategy',
      dimensionIds: ['dim_shift_rest'],
      status: 'active',
      frequency: { type: 'daily' },
      cue: 'Before sleeping after late shift',
      tinyVersion: 'Write 1 line about tomorrow',
      reminderEnabled: false,
      createdAt: isoAt(created, 6),
      createdLocalDate: created,
    },
    {
      id: 'qa_sw_rent',
      name: 'Pay rent',
      domain: 'strategy',
      dimensionIds: ['dim_life_admin'],
      status: 'active',
      frequency: { type: 'daily' },
      oneOffDate: today,
      cue: 'Before dinner',
      tinyVersion: 'Check bank balance',
      reminderEnabled: false,
      createdAt: isoAt(subtractDays(today, 2), 12),
      createdLocalDate: subtractDays(today, 2),
    },
    {
      id: 'qa_sw_dentist',
      name: 'Call dentist for checkup',
      domain: 'body',
      dimensionIds: ['dim_life_admin'],
      status: 'active',
      frequency: { type: 'daily' },
      oneOffDate: addDays(today, 1),
      reminderEnabled: false,
      createdAt: isoAt(today, 9),
      createdLocalDate: today,
    },
    {
      id: 'qa_sw_walk',
      name: 'Sunlight walk 15 min',
      domain: 'body',
      dimensionIds: ['dim_shift_rest'],
      status: 'active',
      frequency: { type: 'daily' },
      cue: 'First hour awake',
      tinyVersion: 'Stand on the balcony 2 min',
      reminderEnabled: true,
      reminderTime: '17:00',
      createdAt: isoAt(created, 6),
      createdLocalDate: created,
    },
  ];
  ds.habits.push(...habits);

  ds.routines.push({
    id: 'qa_rt_sw_weekly',
    title: 'Post-shift Reset',
    actionIds: ['qa_sw_mobility', 'qa_sw_journal'],
    weeklyQuota: 3,
    timeWindow: 'evening',
    status: 'active',
  });

  ds.goals.push({
    id: 'qa_sw_goal_admin',
    title: 'Stay on top of monthly errands',
    domain: 'strategy',
    dimensionIds: ['dim_life_admin'],
    status: 'active',
    targets: [{ id: 'qsw_1', text: 'Clear rent & dentist appointment', completed: false }],
  });
  ds.relations.push(goalActionRelation('qa_sw_goal_admin', 'qa_sw_rent'));

  for (let daysAgo = 20; daysAgo >= 0; daysAgo--) {
    const date = subtractDays(today, daysAgo);
    const isRest = restDates.has(date);
    for (const habit of habits) {
      if (habit.oneOffDate && habit.oneOffDate !== date) continue;
      if (!isActionDue(habit, date)) continue;
      if (habit.createdLocalDate && date < habit.createdLocalDate) continue;

      let status: OccurrenceRecord['status'] = 'completed';
      let reason: string | null = null;
      let rescheduledTo: string | undefined;
      let version: 'full' | 'tiny' = 'full';

      if (isRest) {
        status = 'excused';
        reason = 'rest_day';
      } else if (daysAgo === 0) {
        if (habit.id === 'qa_sw_journal') status = 'completed';
        else if (habit.id === 'qa_sw_walk') status = 'expected';
        else if (habit.id === 'qa_sw_rent') status = 'expected';
        else if (habit.id === 'qa_sw_mobility') {
          status = 'missed';
          reason = 'skipped';
        }
      } else if (daysAgo === 1 && habit.id === 'qa_sw_walk') {
        status = 'expected'; // Grace day 1 open
      } else if (daysAgo === 2 && habit.id === 'qa_sw_journal') {
        status = 'expected'; // Grace day 2 open
      } else if (daysAgo === 4 && habit.id === 'qa_sw_walk') {
        status = 'excused';
        reason = 'parked';
        rescheduledTo = subtractDays(today, 3);
      } else if (daysAgo >= 5 && daysAgo % 4 === 0 && habit.id === 'qa_sw_journal') {
        status = 'unknown';
      } else if (daysAgo % 3 === 0) {
        version = 'tiny';
      }

      ds.occurrences.push({
        id: `qa_occ_${habit.id}_${date}`,
        habitId: habit.id,
        scheduledFor: date,
        status,
        completedAt: status === 'completed' ? isoAt(date, 18, 20) : null,
        ...(status === 'completed' ? { completionVersion: version, completionVersionText: version === 'tiny' ? habit.tinyVersion ?? null : null } : {}),
        reason,
        ...(rescheduledTo ? { rescheduledTo } : {}),
        attribution: { primary: habit.domain },
      });
    }
  }

  return ds;
}

function buildPowerUser(today: string): QaPersonaDataset {
  const ds = emptyDataset('power_user');
  baseOnboarded(ds, today, 'tracks systems calmly without losing the big picture');

  ds.dimensions.push(
    { id: 'dim_strength', label: 'Strength & Mobility' },
    { id: 'dim_craft', label: 'Engineering Craft' },
    { id: 'dim_finance', label: 'Personal Finance' },
    { id: 'dim_writing', label: 'Writing' },
    { id: 'dim_home', label: 'Home Systems' },
    { id: 'dim_old_music', label: 'Guitar (Paused)', archived: true },
  );

  // Doc 19 F2: Two active goals sharing ONE recurring reading action so it is counted ONCE globally.
  ds.goals.push(
    { id: 'qa_pu_g1', title: 'Read 12 non-fiction books this year', domain: 'knowledge', dimensionIds: ['dim_craft'], status: 'active', outcomeMetric: { unit: 'books', baseline: 2, target: 12 }, targets: [{ id: 'qpu_t1', text: 'Finish Designing Data-Intensive Applications', completed: false }] },
    { id: 'qa_pu_g2', title: 'Study systems thinking regularly', domain: 'strategy', dimensionIds: ['dim_craft'], status: 'active', targets: [{ id: 'qpu_t2', text: 'Share 3 architecture notes with team', completed: true, completedOn: subtractDays(today, 8) }] },
    { id: 'qa_pu_g3', title: 'Hold steady 5K & upper body base', domain: 'body', dimensionIds: ['dim_strength'], status: 'paused', targets: [{ id: 'qpu_t3', text: 'Log 12 strength sessions', completed: false }] },
    { id: 'qa_pu_g4', title: 'Automate monthly SIP & expense review', domain: 'strategy', dimensionIds: ['dim_finance'], status: 'completed', targets: [{ id: 'qpu_t4', text: 'Verify 6-month emergency fund', completed: true, completedOn: subtractDays(today, 14) }] },
    { id: 'qa_pu_g5', title: 'Record 10 acoustic guitar covers', domain: 'knowledge', dimensionIds: ['dim_old_music'], status: 'archived', statusBeforeArchive: 'paused', targets: [] },
  );

  ds.goalObservations.push(
    { id: 'qa_pu_obs_1', goalId: 'qa_pu_g1', localDate: subtractDays(today, 20), recordedAt: isoAt(subtractDays(today, 20), 21), text: 'Finished book #3', value: 3, unit: 'books', source: 'self_reported' },
    { id: 'qa_pu_obs_2', goalId: 'qa_pu_g1', localDate: subtractDays(today, 5), recordedAt: isoAt(subtractDays(today, 5), 21), text: 'Finished book #5', value: 5, unit: 'books', source: 'self_reported' },
    { id: 'qa_pu_obs_3', goalId: 'qa_pu_g2', localDate: subtractDays(today, 4), recordedAt: isoAt(subtractDays(today, 4), 19), text: 'Unit mismatch note', value: 40, unit: 'minutes', source: 'self_reported' },
  );

  const created = subtractDays(today, 35);
  const specs: { id: string; name: string; domain: HabitRecord['domain']; dim: string[]; freq: HabitRecord['frequency']; time?: string; tiny?: string; cue?: string }[] = [
    { id: 'qa_pu_h01', name: 'Read 20 min before sleep', domain: 'knowledge', dim: ['dim_craft'], freq: { type: 'daily' }, time: '22:00', tiny: 'Read 2 pages', cue: 'Lamp on, phone outside' },
    { id: 'qa_pu_h02', name: 'Strength session 45 min', domain: 'body', dim: ['dim_strength'], freq: { type: 'weekly', days: [1, 3, 5] }, time: '07:00', tiny: '2 sets push-ups', cue: 'Gym bag by door' },
    { id: 'qa_pu_h03', name: 'Morning walk 3 km 🌅', domain: 'body', dim: ['dim_strength'], freq: { type: 'daily' }, time: '06:30', tiny: 'Walk 500 m', cue: 'Shoes on after water' },
    { id: 'qa_pu_h04', name: 'Write 500 words for weekly technical note before checking Slack', domain: 'strategy', dim: ['dim_writing', 'dim_craft'], freq: { type: 'weekly', days: [1, 2, 3, 4, 5] }, time: '08:30', tiny: 'Draft 3 sentences', cue: 'Open blank note first' },
    { id: 'qa_pu_h05', name: 'Inbox zero triage 10 min', domain: 'strategy', dim: ['dim_home'], freq: { type: 'daily' }, time: '09:15', tiny: 'Archive 5 emails' },
    { id: 'qa_pu_h06', name: 'Drink 3 L water', domain: 'body', dim: ['dim_strength'], freq: { type: 'daily' }, time: '11:00', tiny: '1 glass' },
    { id: 'qa_pu_h07', name: 'Midday posture & dead hang 2 min', domain: 'body', dim: ['dim_strength'], freq: { type: 'daily' }, time: '13:00', tiny: '30 sec hang' },
    { id: 'qa_pu_h08', name: 'Review PRs calmly 30 min', domain: 'strategy', dim: ['dim_craft'], freq: { type: 'weekly', days: [1, 2, 3, 4, 5] }, time: '14:30', tiny: 'Review 1 PR' },
    { id: 'qa_pu_h09', name: 'Log daily expenses in rupees ₹', domain: 'strategy', dim: ['dim_finance'], freq: { type: 'daily' }, time: '20:30', tiny: 'Check UPI history' },
    { id: 'qa_pu_h10', name: 'Evening stretch 10 min', domain: 'body', dim: ['dim_strength'], freq: { type: 'daily' }, time: '19:30', tiny: 'Touch toes 30 sec' },
    { id: 'qa_pu_h11', name: 'Kitchen counter reset', domain: 'strategy', dim: ['dim_home'], freq: { type: 'daily' }, time: '21:00', tiny: 'Put 3 dishes away' },
    { id: 'qa_pu_h12', name: 'Plan top 3 priorities for tomorrow morning without overbooking', domain: 'strategy', dim: ['dim_craft'], freq: { type: 'daily' }, time: '21:15', tiny: 'Write #1 priority' },
    { id: 'qa_pu_h13', name: 'Sleep 7.5 h', domain: 'body', dim: ['dim_strength'], freq: { type: 'daily' }, time: '22:45', tiny: 'Lights dim at 10:30' },
    { id: 'qa_pu_h14', name: 'Weekly portfolio rebalance check', domain: 'strategy', dim: ['dim_finance'], freq: { type: 'weekly', days: [0] }, time: '10:00', tiny: 'Open spreadsheet' },
    { id: 'qa_pu_h15', name: 'Backup laptop & photos', domain: 'strategy', dim: ['dim_home'], freq: { type: 'weekly', days: [6] }, time: '11:30', tiny: 'Plug in SSD' },
    { id: 'qa_pu_h16', name: 'Practice system design question 25 min', domain: 'knowledge', dim: ['dim_craft'], freq: { type: 'weekly', days: [2, 4, 6] }, time: '17:30', tiny: 'Sketch boxes 5 min' },
    { id: 'qa_pu_h17', name: 'Call parents or sibling', domain: 'strategy', dim: ['dim_home'], freq: { type: 'weekly', days: [0, 3] }, time: '19:00', tiny: 'Send voice note' },
    { id: 'qa_pu_h18', name: 'Zero caffeine after 3 PM', domain: 'body', dim: ['dim_strength'], freq: { type: 'daily' }, time: '15:00', tiny: 'Switch to herbal tea' },
  ];

  for (const s of specs) {
    ds.habits.push({
      id: s.id,
      name: s.name,
      domain: s.domain,
      dimensionIds: s.dim,
      status: 'active',
      frequency: s.freq,
      cue: s.cue,
      tinyVersion: s.tiny,
      reminderEnabled: Boolean(s.time),
      reminderTime: s.time,
      createdAt: isoAt(created, 6),
      createdLocalDate: created,
    });
  }

  ds.relations.push(
    goalActionRelation('qa_pu_g1', 'qa_pu_h01'),
    goalActionRelation('qa_pu_g2', 'qa_pu_h01'),
    goalActionRelation('qa_pu_g2', 'qa_pu_h16'),
    goalActionRelation('qa_pu_g3', 'qa_pu_h02'),
  );

  // Notice qa_pu_h01 is intentionally in two routines to verify dedupe in groupRoutineActions.
  ds.routines.push(
    { id: 'qa_rt_pu_am', title: 'Morning Launch Sequence', actionIds: ['qa_pu_h03', 'qa_pu_h02', 'qa_pu_h04', 'qa_pu_h05'], optionalActionIds: ['qa_pu_h05'], timeWindow: 'morning', status: 'active' },
    { id: 'qa_rt_pu_pm', title: 'Afternoon Deep Block', actionIds: ['qa_pu_h06', 'qa_pu_h07', 'qa_pu_h08', 'qa_pu_h18'], timeWindow: 'afternoon', status: 'active' },
    { id: 'qa_rt_pu_ev', title: 'Evening Shutdown & Reset', actionIds: ['qa_pu_h10', 'qa_pu_h09', 'qa_pu_h11', 'qa_pu_h12', 'qa_pu_h01'], timeWindow: 'evening', status: 'active' },
    { id: 'qa_rt_pu_night', title: 'Wind-down (Late Night Window)', actionIds: ['qa_pu_h01', 'qa_pu_h13'], timeWindow: 'custom', customWindowLabel: 'Wind-down', windowStart: '22:00', windowEnd: '23:30', status: 'active' },
  );

  for (let daysAgo = 34; daysAgo >= 0; daysAgo--) {
    const date = subtractDays(today, daysAgo);
    for (const [idx, habit] of ds.habits.entries()) {
      if (!isActionDue(habit, date)) continue;
      const status: OccurrenceRecord['status'] = daysAgo === 0
        ? (idx < 4 ? 'completed' : 'expected')
        : (daysAgo + idx) % 8 === 0
          ? 'unknown'
          : 'completed';
      ds.occurrences.push({
        id: `qa_occ_${habit.id}_${date}`,
        habitId: habit.id,
        scheduledFor: date,
        status,
        completedAt: status === 'completed' ? isoAt(date, 7 + (idx % 12), 15) : null,
        attribution: { primary: habit.domain },
      });
    }
    if (daysAgo % 2 === 0 && daysAgo > 0) {
      const wo: WorkoutEntry = {
        id: `qa_pu_wo_${date}`,
        date,
        axis: 'body',
        title: daysAgo % 4 === 0 ? 'Upper strength' : 'Lower strength',
        durationMinutes: 45,
        notes: daysAgo % 4 === 0 ? 'Controlled upper session.' : 'Steady squat progression.',
        isBenchmarkAttempt: false,
        supportingFactIds: [`qa_pu_fact_${date}`],
        createdAt: isoAt(date, 7),
        exercises: [{ name: 'Barbell squat', kind: 'strength', sets: 3, reps: 8, weight: 60 + Math.floor((34 - daysAgo) / 7) * 2.5 }],
      };
      ds.gymSessions.push(wo);
      ds.facts.push({ id: `qa_pu_fact_${date}`, type: 'body.workout.logged', localDate: date, objectId: wo.id, value: 45, createdAt: wo.createdAt });
    }
  }

  return ds;
}

function buildMinimalist(today: string): QaPersonaDataset {
  const ds = emptyDataset('minimalist');
  baseOnboarded(ds, today, 'keeps things tiny and sustainable');
  ds.settings.push({ id: `restDay:${today}`, key: `restDay:${today}`, value: true });

  const created = subtractDays(today, 10);
  const habits: HabitRecord[] = [
    { id: 'qa_min_doom', name: 'No doomscrolling after 10 PM', domain: 'strategy', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 21), createdLocalDate: created },
    { id: 'qa_min_walk', name: 'Walk 10 min', domain: 'body', status: 'active', frequency: { type: 'daily' }, tinyVersion: 'Step outside for 2 min', createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_min_paused', name: 'Cold shower', domain: 'body', status: 'paused', frequency: { type: 'daily' }, inactivePeriods: [{ from: subtractDays(today, 5) }], createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_min_archived', name: 'Track every snack', domain: 'body', status: 'archived', frequency: { type: 'daily' }, inactivePeriods: [{ from: subtractDays(today, 3) }], createdAt: isoAt(created, 7), createdLocalDate: created },
  ];
  ds.habits.push(...habits);

  for (let daysAgo = 9; daysAgo >= 0; daysAgo--) {
    const date = subtractDays(today, daysAgo);
    for (const habit of habits) {
      if (habit.status !== 'active') continue;
      const status: OccurrenceRecord['status'] = daysAgo === 0 ? 'excused' : (daysAgo % 3 === 0 ? 'unknown' : 'completed');
      ds.occurrences.push({
        id: `qa_occ_${habit.id}_${date}`,
        habitId: habit.id,
        scheduledFor: date,
        status,
        reason: status === 'excused' ? 'rest_day' : null,
        completedAt: status === 'completed' ? isoAt(date, 20) : null,
        attribution: { primary: habit.domain },
      });
    }
  }
  return ds;
}

function buildHinglishEdges(today: string): QaPersonaDataset {
  const ds = emptyDataset('hinglish_edges');
  baseOnboarded(ds, today, 'simple daily habits in my own words');

  const created = subtractDays(today, 5);
  const habits: HabitRecord[] = [
    { id: 'qa_hi_paani', name: 'Subah 2 glass paani', domain: 'body', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_hi_walk', name: 'Walk 3 km', domain: 'body', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_hi_med', name: 'Meditate 15m', domain: 'strategy', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_hi_pushups', name: '50 push-ups', domain: 'body', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_hi_sleep', name: 'Sleep 6.5 hrs', domain: 'body', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_hi_journal', name: 'Journal 1 line', domain: 'strategy', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_hi_read', name: 'Read chapter 4', domain: 'knowledge', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_hi_combo', name: 'Read 20 min before sleep', domain: 'knowledge', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 7), createdLocalDate: created },
  ];
  ds.habits.push(...habits);

  for (let daysAgo = 4; daysAgo >= 0; daysAgo--) {
    const date = subtractDays(today, daysAgo);
    for (const [idx, habit] of habits.entries()) {
      const status: OccurrenceRecord['status'] = daysAgo === 0 ? 'expected' : ((daysAgo + idx) % 4 === 0 ? 'unknown' : 'completed');
      ds.occurrences.push({
        id: `qa_occ_${habit.id}_${date}`,
        habitId: habit.id,
        scheduledFor: date,
        status,
        completedAt: status === 'completed' ? isoAt(date, 9 + idx) : null,
        attribution: { primary: habit.domain },
      });
    }
  }

  const meals: FoodEntry[] = [
    { id: 'qa_hi_meal_1', date: today, axis: 'body', type: 'meal', title: 'Poha with sev & chai', meal: 'Breakfast', serving: '1 plate · 1 cup', calories: 380, protein: 9, carbs: 58, fat: 12, fiber: 4, sodium: 410, createdAt: isoAt(today, 9) },
    { id: 'qa_hi_meal_2', date: today, axis: 'body', type: 'meal', title: 'Dal chawal & papad', meal: 'Lunch', serving: '1 plate', calories: 520, protein: 17, carbs: 84, fat: 11, fiber: 8, sodium: 560, createdAt: isoAt(today, 13, 30) },
  ];
  ds.logs.push(...meals);
  return ds;
}

function buildLegacy(today: string): QaPersonaDataset {
  const ds = emptyDataset('legacy');
  baseOnboarded(ds, today, 'migrated from older v1 data');

  const created = subtractDays(today, 18);
  const habits: HabitRecord[] = [
    { id: 'qa_leg_blank', name: 'Tidy workspace', domain: '', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 9), createdLocalDate: created },
    { id: 'qa_leg_disc', name: 'No snooze button', domain: 'discipline', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_leg_old_dim', name: 'Sketch UI wireframe', domain: '', dimensionIds: ['creativity'], status: 'active', frequency: { type: 'weekly', days: [2, 4, 6] }, createdAt: isoAt(created, 19), createdLocalDate: created },
    { id: 'qa_leg_social', name: 'Message one friend', domain: '', dimensionIds: ['social'], status: 'active', frequency: { type: 'weekly', days: [0, 5] }, createdAt: isoAt(created, 18), createdLocalDate: created },
  ];
  ds.habits.push(...habits);

  ds.goals.push({
    id: 'qa_leg_goal',
    title: 'Ship weekend mini project',
    domain: 'creativity',
    secondaryDomain: 'social',
    status: 'paused',
    targets: [{ id: 'qleg_1', text: 'Sketch first screen', completed: true, completedOn: subtractDays(today, 12), completedAxis: 'creativity' }],
  });

  for (let daysAgo = 12; daysAgo >= 0; daysAgo--) {
    const date = subtractDays(today, daysAgo);
    for (const habit of habits) {
      if (!isActionDue(habit, date)) continue;
      // Legacy v1 auto-missed rows without reason should count as unrecorded in summarizePlan.
      const status: OccurrenceRecord['status'] = daysAgo === 0 ? 'expected' : daysAgo % 5 === 0 ? 'missed' : 'completed';
      ds.occurrences.push({
        id: `qa_occ_${habit.id}_${date}`,
        habitId: habit.id,
        scheduledFor: date,
        status,
        completedAt: status === 'completed' ? isoAt(date, 10) : null,
        attribution: { primary: habit.domain || 'strategy' },
      });
    }
  }
  ds.evidence.push({ id: 'qa_leg_ev_1', type: 'note', axis: 'creativity', date: subtractDays(today, 6), title: 'Old wireframe sketch', objectId: 'qa_leg_old_dim' });
  return ds;
}

export function buildQaPersonaRecords(personaId: QaPersonaId, today = localDateStr()): QaPersonaDataset {
  switch (personaId) {
    case 'fresh': return emptyDataset('fresh');
    case 'student': return buildStudent(today);
    case 'shift_worker': return buildShiftWorker(today);
    case 'power_user': return buildPowerUser(today);
    case 'minimalist': return buildMinimalist(today);
    case 'hinglish_edges': return buildHinglishEdges(today);
    case 'legacy': return buildLegacy(today);
  }
}

export async function clearDemoDatabaseTables(db: SQLiteDatabase): Promise<void> {
  const dbFile = typeof db.databasePath === 'string' ? db.databasePath.split(/[\\/]/).at(-1) : '';
  if (dbFile !== DEMO_DB_NAME) {
    throw new Error('Refusing to clear non-demo database.');
  }
  await db.withExclusiveTransactionAsync(async transaction => {
    for (const store of LAUNCH_STORES) {
      await transaction.runAsync(`DELETE FROM ${store}`);
    }
  });
}

async function writePersonaDataset(db: SQLiteDatabase, dataset: QaPersonaDataset): Promise<void> {
  const dbFile = typeof db.databasePath === 'string' ? db.databasePath.split(/[\\/]/).at(-1) : '';
  if (dbFile !== DEMO_DB_NAME) {
    throw new Error('QA personas can only be written into the demo database.');
  }
  await db.withExclusiveTransactionAsync(async transaction => {
    for (const store of LAUNCH_STORES) {
      await transaction.runAsync(`DELETE FROM ${store}`);
    }
    for (const row of dataset.appMeta) await appMetaRepository.write(transaction, row);
    for (const row of dataset.axisConfig) await axisConfigRepository.write(transaction, row);
    for (const row of dataset.settings) await settingsRepository.write(transaction, row);
    for (const row of dataset.dimensions) await dimensionsRepository.write(transaction, row);
    for (const row of dataset.goals) await goalsRepository.write(transaction, row);
    for (const row of dataset.goalObservations) await observationsRepository.write(transaction, row);
    for (const row of dataset.habits) await habitsRepository.write(transaction, row);
    for (const row of dataset.occurrences) await occurrencesRepository.write(transaction, row);
    for (const row of dataset.routines) await routinesRepository.write(transaction, row);
    for (const row of dataset.relations) await relationsRepository.write(transaction, row);
    for (const row of dataset.learnings) await learningsRepository.write(transaction, row);
    for (const row of dataset.books) await booksRepository.write(transaction, row);
    for (const row of dataset.logs) await logsRepository.write(transaction, row);
    for (const row of dataset.evidence) await evidenceRepository.write(transaction, row);
    for (const row of dataset.facts) await factsRepository.write(transaction, row);
    for (const row of dataset.gymSessions) await gymSessionsRepository.write(transaction, row);
  });
}

export async function seedQaPersona(personaId: QaPersonaId, today = localDateStr()): Promise<void> {
  if (!__DEV__) throw new Error('QA personas are only available in development builds.');
  const dataset = buildQaPersonaRecords(personaId, today);
  await setActiveDatabase(DEMO_DB_NAME, async db => {
    await writePersonaDataset(db, dataset);
  });
  notifyActivityChanged();
}

export async function resetDemoToOnboarding(): Promise<void> {
  await seedQaPersona('fresh');
}
