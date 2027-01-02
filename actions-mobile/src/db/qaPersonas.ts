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
  | 'sugar_reset'
  | 'home_walker'
  | 'hostel_student'
  | 'gym_beginner'
  | 'serious_lifter'
  | 'caregiver'
  | 'gentle_recovery'
  | 'sport_athlete'
  | 'longevity_pro'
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
    id: 'sugar_reset',
    label: 'Sugar & junk reset (no gym)',
    summary: 'Cut sugary drinks & evening junk food with hidden calories and zero gym plan.',
    focus: 'Tests non-gym Fuel onboarding, hidden nutrition numbers, swap logs, and clean-eating habits.',
    onboardingDraft: { mode: 'goal', goal: 'Cut added sugar and late-night junk food', why: 'Steadier energy and lighter mornings without crash diets.', routine: '', action: 'No sugary drinks today', repeat: true, reminder: true },
  },
  {
    id: 'home_walker',
    label: 'Home walker & mobility (no gym)',
    summary: 'Gentle walks, Surya Namaskar, water, and sleep with zero barbell sessions.',
    focus: 'Tests non-gym movement in Vitality without forcing sets, reps, or gym PRs.',
    onboardingDraft: { mode: 'routine', goal: '', why: '', routine: 'Morning Wake-up', action: 'Walk 20 min outside', repeat: true, reminder: true },
  },
  {
    id: 'hostel_student',
    label: 'Hostel / PG tiffin student',
    summary: 'Mess food + cheap protein add-ons (eggs, dahi, chana, sattu) & late-night swaps.',
    focus: 'Tests no-kitchen budget nutrition linked directly to study focus & sleep.',
    onboardingDraft: { mode: 'goal', goal: 'Stay energized through exams on hostel food', why: 'Cheap add-ons beat skipping meals or 1 AM Maggi.', routine: '', action: 'Add 1 cheap protein anchor to lunch', repeat: true, reminder: false },
  },
  {
    id: 'gym_beginner',
    label: 'First-time gym beginner',
    summary: '3-day simple full-body plan, busy-gym friendly lifts, and protein-first home food.',
    focus: 'Tests approachable beginner strength + simple veg/egg protein anchors.',
    onboardingDraft: { mode: 'goal', goal: 'Build strength 3x a week without overthinking', why: 'Show up consistently and eat protein with every meal.', routine: '', action: 'Full-body beginner workout 40 min', repeat: true, reminder: true },
  },
  {
    id: 'serious_lifter',
    label: 'Serious lifter (cut / gain)',
    summary: '4-day Upper/Lower split, full macros (2200 kcal / 150g protein), saved meals & PRs.',
    focus: 'Tests full Train + Fuel + Records experience with progressive overload.',
    onboardingDraft: { mode: 'goal', goal: 'Complete a lean 12-week strength block', why: 'Keep strength climbing while hitting daily protein.', routine: '', action: 'Hit 150g protein target', repeat: true, reminder: true },
  },
  {
    id: 'caregiver',
    label: 'Caregiver / family cook',
    summary: 'Regular meal-timing rhythm, iron/protein swaps, and 10-min movement pockets.',
    focus: 'Tests realistic non-gym rhythm for people caring for others with constant interruptions.',
    onboardingDraft: { mode: 'routine', goal: '', why: '', routine: 'My Daily Energy Anchor', action: 'Eat a real lunch before 2 PM', repeat: true, reminder: true },
  },
  {
    id: 'gentle_recovery',
    label: 'PCOS / thyroid / post-injury gentle',
    summary: 'Calm walks, sleep, low-sugar rhythm, hidden calories, and zero PR/deficit pressure.',
    focus: 'Tests doctor-aligned gentle mode with qualitative notes and no calorie shaming.',
    onboardingDraft: { mode: 'goal', goal: 'Support steady hormones & energy gently', why: 'Consistency and calm sleep beat aggressive crash diets.', routine: '', action: 'Gentle walk 20 min after lunch', repeat: true, reminder: false },
  },
  {
    id: 'sport_athlete',
    label: 'Badminton & 5K runner (no gym)',
    summary: 'Match & run logs, pre-game carbs, electrolytes, and ankle/knee mobility.',
    focus: 'Tests sport/cardio logging without forcing barbell bench press plans.',
    onboardingDraft: { mode: 'routine', goal: '', why: '', routine: 'Court & Run Prep', action: 'Ankle & knee warm-up 10 min', repeat: true, reminder: false },
  },
  {
    id: 'longevity_pro',
    label: '35+ longevity professional',
    summary: 'Steps, strength 2x/wk, fiber & protein, sleep 7.5h, and quarterly HbA1c/waist goals.',
    focus: 'Tests long-horizon health outcomes kept separate from daily consistency.',
    onboardingDraft: { mode: 'goal', goal: 'Improve energy & bring HbA1c under 5.6', why: 'Small daily habits for the next 30 years.', routine: '', action: 'Walk 8000 steps', repeat: true, reminder: true },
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

function buildSugarReset(today: string): QaPersonaDataset {
  const ds = emptyDataset('sugar_reset');
  baseOnboarded(ds, today, 'eats simple home food without stressing over calories');
  ds.settings.push({ id: 'bodyHideNutritionNumbers', key: 'bodyHideNutritionNumbers', value: true });

  ds.dimensions.push(
    { id: 'dim_fuel_habits', label: 'Cleaner Eating' },
    { id: 'dim_daily_energy', label: 'Daily Energy' },
  );

  ds.goals.push({
    id: 'qa_sr_goal_sugar',
    title: 'Go 21 days with fewer sugary snacks',
    domain: 'body',
    dimensionIds: ['dim_fuel_habits', 'dim_daily_energy'],
    status: 'active',
    why: 'Less sugar means steadier afternoon focus and no 4 PM crash.',
    desiredOutcome: 'Swap packaged snacks & sugary drinks for fruit, nuts, or home food most days.',
    outcomeMetric: { unit: 'clean days', baseline: 2, target: 21 },
    targets: [
      { id: 'qsr_1', text: '7 days with no sugary drinks', completed: true, completedOn: subtractDays(today, 4), completedAxis: 'body' },
      { id: 'qsr_2', text: 'Replace evening chips/samosa 5 times this week', completed: false },
    ],
  });
  ds.goalObservations.push(
    { id: 'qa_sr_obs_1', goalId: 'qa_sr_goal_sugar', localDate: subtractDays(today, 10), recordedAt: isoAt(subtractDays(today, 10), 21), text: 'First week without cold drinks', value: 5, unit: 'clean days', source: 'self_reported' },
    { id: 'qa_sr_obs_2', goalId: 'qa_sr_goal_sugar', localDate: subtractDays(today, 3), recordedAt: isoAt(subtractDays(today, 3), 21), text: 'Mostly home food, one festival sweet', value: 11, unit: 'clean days', source: 'self_reported' },
  );

  const created = subtractDays(today, 14);
  const habits: HabitRecord[] = [
    { id: 'qa_sr_no_sugar', name: 'No sugary drinks today', domain: 'body', dimensionIds: ['dim_fuel_habits'], status: 'active', frequency: { type: 'daily' }, cue: 'When reaching for chai/cola in the afternoon', tinyVersion: 'Skip just the evening sweet drink', reminderEnabled: true, reminderTime: '16:00', createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_sr_home_dinner', name: 'Home-cooked dinner (no delivery)', domain: 'body', dimensionIds: ['dim_fuel_habits'], status: 'active', frequency: { type: 'daily' }, cue: 'Decide dinner before 6 PM', tinyVersion: 'Keep the meal simple: dal-roti or khichdi', reminderEnabled: true, reminderTime: '18:00', createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_sr_snack_swap', name: 'Swap junk snack for fruit or nuts', domain: 'body', dimensionIds: ['dim_fuel_habits'], status: 'active', frequency: { type: 'weekly', days: [1, 2, 3, 4, 5] }, cue: 'During the 5 PM craving', tinyVersion: 'Eat 1 banana or handful of roasted chana', reminderEnabled: false, createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_sr_water', name: 'Drink 2 L water', domain: 'body', dimensionIds: ['dim_daily_energy'], status: 'active', frequency: { type: 'daily' }, cue: 'Before reaching for a snack', tinyVersion: '1 full glass first', reminderEnabled: false, createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_sr_walk', name: 'Evening walk 20 min', domain: 'body', dimensionIds: ['dim_daily_energy'], status: 'active', frequency: { type: 'daily' }, cue: 'Right after dinner', tinyVersion: 'Walk 5 min around the block', reminderEnabled: false, createdAt: isoAt(created, 8), createdLocalDate: created },
  ];
  ds.habits.push(...habits);
  ds.relations.push(
    goalActionRelation('qa_sr_goal_sugar', 'qa_sr_no_sugar'),
    goalActionRelation('qa_sr_goal_sugar', 'qa_sr_home_dinner'),
    goalActionRelation('qa_sr_goal_sugar', 'qa_sr_snack_swap'),
  );
  ds.routines.push({
    id: 'qa_rt_sr_evening',
    title: 'Evening Craving Guard',
    actionIds: ['qa_sr_no_sugar', 'qa_sr_snack_swap', 'qa_sr_home_dinner', 'qa_sr_walk'],
    optionalActionIds: ['qa_sr_walk'],
    timeWindow: 'evening',
    status: 'active',
  });

  const swaps: { title: string; meal: FoodEntry['meal']; serving: string; calories: number; protein: number; carbs: number; fat: number; fiber: number; sodium: number }[] = [
    { title: 'Fruit bowl & soaked almonds (skipped biscuits)', meal: 'Breakfast', serving: '1 bowl', calories: 260, protein: 7, carbs: 36, fat: 10, fiber: 6, sodium: 20 },
    { title: 'Dal, 2 roti & cucumber salad', meal: 'Lunch', serving: '1 plate', calories: 470, protein: 17, carbs: 66, fat: 12, fiber: 9, sodium: 420 },
    { title: 'Roasted chana instead of samosa', meal: 'Snack', serving: '1 small bowl', calories: 160, protein: 9, carbs: 24, fat: 3, fiber: 6, sodium: 180 },
    { title: 'Moong khichdi & curd (no delivery)', meal: 'Dinner', serving: '1 bowl', calories: 410, protein: 15, carbs: 60, fat: 10, fiber: 7, sodium: 340 },
  ];

  for (let daysAgo = 13; daysAgo >= 0; daysAgo--) {
    const date = subtractDays(today, daysAgo);
    for (const [idx, habit] of habits.entries()) {
      if (!isActionDue(habit, date)) continue;
      const status: OccurrenceRecord['status'] = daysAgo === 0
        ? (idx === 0 ? 'completed' : 'expected')
        : (daysAgo + idx) % 6 === 0
          ? 'unknown'
          : 'completed';
      const tiny = status === 'completed' && daysAgo > 0 && (daysAgo + idx) % 4 === 0;
      ds.occurrences.push({
        id: `qa_occ_${habit.id}_${date}`,
        habitId: habit.id,
        scheduledFor: date,
        status,
        completedAt: status === 'completed' ? isoAt(date, 16 + idx % 5) : null,
        ...(status === 'completed' ? { completionVersion: tiny ? 'tiny' : 'full', completionVersionText: tiny ? habit.tinyVersion ?? null : null } : {}),
        attribution: { primary: habit.domain },
      });
    }
    if (daysAgo <= 6) {
      for (const [mIdx, meal] of swaps.entries()) {
        const entry: FoodEntry = {
          id: `qa_sr_meal_${date}_${mIdx}`,
          date,
          axis: 'body',
          type: 'meal',
          ...meal,
          createdAt: isoAt(date, 8 + mIdx * 4),
        };
        ds.logs.push(entry);
      }
      ds.logs.push(
        { id: `qa_sr_water_${date}`, date, axis: 'body', type: 'water', amount: 1800 + (daysAgo % 3) * 250, unit: 'ml', createdAt: isoAt(date, 20) },
      );
    }
  }
  return ds;
}

function buildHomeWalker(today: string): QaPersonaDataset {
  const ds = emptyDataset('home_walker');
  baseOnboarded(ds, today, 'moves gently every day with zero gym pressure');

  ds.dimensions.push(
    { id: 'dim_hw_move', label: 'Daily Movement' },
    { id: 'dim_hw_rest', label: 'Sleep & Calm' },
  );

  ds.goals.push({
    id: 'qa_hw_goal_walk',
    title: 'Walk 150 minutes a week & stay stiff-free',
    domain: 'body',
    dimensionIds: ['dim_hw_move'],
    status: 'active',
    why: 'Feels good on back & neck without needing a gym membership.',
    outcomeMetric: { unit: 'min/week', baseline: 60, target: 150 },
    targets: [
      { id: 'qhw_1', text: 'Hit 120 walking minutes in one week', completed: true, completedOn: subtractDays(today, 3), completedAxis: 'body' },
      { id: 'qhw_2', text: 'Do Surya Namaskar 10 mornings in a month', completed: false },
    ],
  });
  ds.goalObservations.push(
    { id: 'qa_hw_obs_1', goalId: 'qa_hw_goal_walk', localDate: subtractDays(today, 10), recordedAt: isoAt(subtractDays(today, 10), 20), text: 'First tracked week', value: 95, unit: 'min/week', source: 'self_reported' },
    { id: 'qa_hw_obs_2', goalId: 'qa_hw_goal_walk', localDate: subtractDays(today, 3), recordedAt: isoAt(subtractDays(today, 3), 20), text: 'Added post-lunch stroll', value: 125, unit: 'min/week', source: 'self_reported' },
  );

  const created = subtractDays(today, 12);
  const habits: HabitRecord[] = [
    { id: 'qa_hw_walk', name: 'Walk 20 min outside', domain: 'body', dimensionIds: ['dim_hw_move'], status: 'active', frequency: { type: 'daily' }, cue: 'After morning tea', tinyVersion: '5-minute terrace walk', reminderEnabled: true, reminderTime: '07:30', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_hw_surya', name: 'Surya Namaskar & stretch 10 min', domain: 'body', dimensionIds: ['dim_hw_move'], status: 'active', frequency: { type: 'weekly', days: [1, 2, 3, 4, 5, 6] }, cue: 'Roll out mat beside bed', tinyVersion: '2 slow rounds', reminderEnabled: false, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_hw_water', name: 'Drink 2 L water', domain: 'body', dimensionIds: ['dim_hw_rest'], status: 'active', frequency: { type: 'daily' }, cue: 'Keep bottle on desk', tinyVersion: '1 glass after waking up', reminderEnabled: false, createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_hw_sleep', name: 'Sleep 7.5 h', domain: 'body', dimensionIds: ['dim_hw_rest'], status: 'active', frequency: { type: 'daily' }, cue: 'Dim lights at 10:30 PM', tinyVersion: 'Phone away 15 min before bed', reminderEnabled: true, reminderTime: '22:30', createdAt: isoAt(created, 7), createdLocalDate: created },
  ];
  ds.habits.push(...habits);
  ds.relations.push(
    goalActionRelation('qa_hw_goal_walk', 'qa_hw_walk'),
    goalActionRelation('qa_hw_goal_walk', 'qa_hw_surya'),
  );
  ds.routines.push({
    id: 'qa_rt_hw_morning',
    title: 'Morning Wake-up',
    actionIds: ['qa_hw_walk', 'qa_hw_surya'],
    optionalActionIds: ['qa_hw_surya'],
    timeWindow: 'morning',
    status: 'active',
  });

  for (let daysAgo = 11; daysAgo >= 0; daysAgo--) {
    const date = subtractDays(today, daysAgo);
    for (const [idx, habit] of habits.entries()) {
      if (!isActionDue(habit, date)) continue;
      const status: OccurrenceRecord['status'] = daysAgo === 0 ? 'expected' : ((daysAgo + idx) % 5 === 0 ? 'unknown' : 'completed');
      ds.occurrences.push({
        id: `qa_occ_${habit.id}_${date}`,
        habitId: habit.id,
        scheduledFor: date,
        status,
        completedAt: status === 'completed' ? isoAt(date, 7 + idx) : null,
        attribution: { primary: habit.domain },
      });
    }
    if (daysAgo > 0 && daysAgo % 2 === 0) {
      const wo: WorkoutEntry = {
        id: `qa_hw_session_${date}`,
        date,
        axis: 'body',
        title: daysAgo % 4 === 0 ? 'Evening park walk' : 'Home mobility & Surya Namaskar',
        durationMinutes: daysAgo % 4 === 0 ? 25 : 15,
        notes: 'Easy, relaxed pace.',
        isBenchmarkAttempt: false,
        supportingFactIds: [`qa_hw_fact_${date}`],
        createdAt: isoAt(date, 18),
        exercises: daysAgo % 4 === 0
          ? [{ name: 'Brisk walk', kind: 'cardio', sets: 0, reps: 0, weight: 0, durationMinutes: 25, distanceKm: 2.1 }]
          : [{ name: 'Surya Namaskar flow', kind: 'bodyweight', sets: 1, reps: 6, weight: 0, durationMinutes: 15 }],
      };
      ds.gymSessions.push(wo);
      ds.facts.push({ id: `qa_hw_fact_${date}`, type: 'body.workout.logged', localDate: date, objectId: wo.id, value: wo.durationMinutes, createdAt: wo.createdAt });
    }
    ds.logs.push(
      { id: `qa_hw_sleep_${date}`, date, axis: 'body', type: 'sleep', amount: 7 + (daysAgo % 3) * 0.3, unit: 'hours', createdAt: isoAt(date, 7) },
      { id: `qa_hw_water_${date}`, date, axis: 'body', type: 'water', amount: 1750 + (daysAgo % 3) * 250, unit: 'ml', createdAt: isoAt(date, 20) },
    );
  }
  return ds;
}

function buildHostelStudent(today: string): QaPersonaDataset {
  const ds = emptyDataset('hostel_student');
  baseOnboarded(ds, today, 'makes hostel food work without expensive meal prep');
  ds.settings.push({ id: 'bodyHideNutritionNumbers', key: 'bodyHideNutritionNumbers', value: true });
  ds.dimensions.push({ id: 'dim_hs_fuel', label: 'Budget Fuel' }, { id: 'dim_hs_study', label: 'Study Stamina' });
  ds.goals.push({
    id: 'qa_hs_goal', title: 'Stay sharp through exams on hostel food', domain: 'body', dimensionIds: ['dim_hs_fuel', 'dim_hs_study'], status: 'active',
    why: 'Adding cheap protein and skipping 1 AM Maggi stops afternoon brain fog.',
    targets: [{ id: 'qhs_1', text: 'Keep roasted chana & peanuts on study desk', completed: true, completedOn: subtractDays(today, 5) }, { id: 'qhs_2', text: 'Skip late-night instant noodles 10 nights', completed: false }],
  });
  const created = subtractDays(today, 12);
  const habits: HabitRecord[] = [
    { id: 'qa_hs_addon', name: 'Add 1 cheap protein anchor to lunch', domain: 'body', dimensionIds: ['dim_hs_fuel'], status: 'active', frequency: { type: 'daily' }, cue: 'Right after taking mess plate', tinyVersion: '1 bowl curd or 2 boiled eggs', createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_hs_snack', name: 'Sattu or chana instead of 1 AM Maggi', domain: 'body', dimensionIds: ['dim_hs_fuel'], status: 'active', frequency: { type: 'daily' }, cue: 'When late-night study hunger hits', tinyVersion: 'Drink 1 glass water first', createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_hs_walk', name: 'Hostel corridor walk 15 min', domain: 'body', dimensionIds: ['dim_hs_study'], status: 'active', frequency: { type: 'daily' }, cue: 'After evening chai', tinyVersion: '5-min terrace stretch', createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_hs_sleep', name: 'Sleep 7 h', domain: 'body', dimensionIds: ['dim_hs_study'], status: 'active', frequency: { type: 'daily' }, cue: 'Close notes by 12:30 AM', tinyVersion: 'Phone on silent on study table', createdAt: isoAt(created, 8), createdLocalDate: created },
  ];
  ds.habits.push(...habits);
  ds.relations.push(goalActionRelation('qa_hs_goal', 'qa_hs_addon'), goalActionRelation('qa_hs_goal', 'qa_hs_snack'));
  for (let d = 9; d >= 0; d--) {
    const date = subtractDays(today, d);
    for (const [i, h] of habits.entries()) {
      const status: OccurrenceRecord['status'] = d === 0 ? (i === 0 ? 'completed' : 'expected') : ((d + i) % 5 === 0 ? 'unknown' : 'completed');
      ds.occurrences.push({ id: `qa_occ_${h.id}_${date}`, habitId: h.id, scheduledFor: date, status, completedAt: status === 'completed' ? isoAt(date, 13 + i) : null, attribution: { primary: h.domain } });
    }
    if (d <= 4) {
      ds.logs.push(
        { id: `qa_hs_m1_${date}`, date, axis: 'body', type: 'meal', title: 'Mess dal-chawal + 2 boiled eggs', meal: 'Lunch', serving: '1 plate + 2 eggs', calories: 580, protein: 26, carbs: 74, fat: 17, fiber: 8, sodium: 610, createdAt: isoAt(date, 13) },
        { id: `qa_hs_m2_${date}`, date, axis: 'body', type: 'meal', title: 'Roasted chana & banana (skipped Maggi)', meal: 'Snack', serving: '1 bowl + 1 banana', calories: 250, protein: 10, carbs: 42, fat: 3, fiber: 7, sodium: 150, createdAt: isoAt(date, 22) },
      );
    }
  }
  return ds;
}

function buildGymBeginner(today: string): QaPersonaDataset {
  const ds = emptyDataset('gym_beginner');
  baseOnboarded(ds, today, 'shows up at the gym simply and hits protein');
  ds.settings.push(
    { id: 'bodyNutritionTargets', key: 'bodyNutritionTargets', value: { calories: 2100, protein: 100, carbs: 250, fat: 65, fiber: 28, sodium: 2000 } },
    { id: 'bodyHideNutritionNumbers', key: 'bodyHideNutritionNumbers', value: false },
    { id: 'bodyWeeklyWorkoutPlan', key: 'bodyWeeklyWorkoutPlan', value: {
      days: [
        { weekday: 0, focus: 'Rest day', isRest: true, exercises: [], items: [] },
        { weekday: 1, focus: 'Beginner Full Body A', exercises: ['Goblet squat', 'Dumbbell bench press', 'Lat pulldown'], items: [{ name: 'Goblet squat', kind: 'strength', sets: 3, reps: 10 }, { name: 'Dumbbell bench press', kind: 'strength', sets: 3, reps: 10 }, { name: 'Lat pulldown', kind: 'strength', sets: 3, reps: 10 }] },
        { weekday: 2, focus: 'Easy walk', isRest: false, exercises: ['Brisk walk'], items: [{ name: 'Brisk walk', kind: 'cardio', durationMinutes: 25, distanceKm: 2 }] },
        { weekday: 3, focus: 'Beginner Full Body B', exercises: ['Leg press', 'Incline push-up', 'Seated cable row'], items: [{ name: 'Leg press', kind: 'strength', sets: 3, reps: 12 }, { name: 'Incline push-up', kind: 'bodyweight', sets: 3, reps: 10 }, { name: 'Seated cable row', kind: 'strength', sets: 3, reps: 10 }] },
        { weekday: 4, focus: 'Rest day', isRest: true, exercises: [], items: [] },
        { weekday: 5, focus: 'Beginner Full Body C', exercises: ['Romanian deadlift', 'Overhead press', 'Plank'], items: [{ name: 'Romanian deadlift', kind: 'strength', sets: 3, reps: 10 }, { name: 'Overhead press', kind: 'strength', sets: 3, reps: 10 }, { name: 'Plank', kind: 'bodyweight', sets: 2, holdSeconds: 30 }] },
        { weekday: 6, focus: 'Rest day', isRest: true, exercises: [], items: [] },
      ],
    } },
  );
  ds.dimensions.push({ id: 'dim_gb_strength', label: 'Beginner Strength' });
  ds.goals.push({ id: 'qa_gb_goal', title: 'Complete 3 beginner gym sessions weekly', domain: 'body', dimensionIds: ['dim_gb_strength'], status: 'active', targets: [{ id: 'qgb_1', text: 'Complete 4 full weeks without quitting', completed: false }] });
  const created = subtractDays(today, 14);
  const habits: HabitRecord[] = [
    { id: 'qa_gb_gym', name: 'Full-body beginner workout 40 min', domain: 'body', dimensionIds: ['dim_gb_strength'], status: 'active', frequency: { type: 'weekly', days: [1, 3, 5] }, cue: 'Gym clothes packed by door', tinyVersion: 'Go inside and do 1 warm-up set', reminderEnabled: true, reminderTime: '18:30', createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_gb_prot', name: 'Include protein anchor at lunch & dinner', domain: 'body', dimensionIds: ['dim_gb_strength'], status: 'active', frequency: { type: 'daily' }, cue: 'Before serving rice or roti', tinyVersion: 'Add 1 bowl dal/paneer/eggs', createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_gb_water', name: 'Drink 2.5 L water', domain: 'body', status: 'active', frequency: { type: 'daily' }, tinyVersion: '1 glass before gym', createdAt: isoAt(created, 8), createdLocalDate: created },
  ];
  ds.habits.push(...habits);
  ds.relations.push(goalActionRelation('qa_gb_goal', 'qa_gb_gym'));
  for (let d = 11; d >= 0; d--) {
    const date = subtractDays(today, d);
    for (const [i, h] of habits.entries()) {
      if (!isActionDue(h, date)) continue;
      const status: OccurrenceRecord['status'] = d === 0 ? 'expected' : ((d + i) % 6 === 0 ? 'unknown' : 'completed');
      ds.occurrences.push({ id: `qa_occ_${h.id}_${date}`, habitId: h.id, scheduledFor: date, status, completedAt: status === 'completed' ? isoAt(date, 19) : null, attribution: { primary: h.domain } });
    }
    const weekday = new Date(`${date}T12:00:00`).getDay();
    if (d > 0 && (weekday === 1 || weekday === 3 || weekday === 5)) {
      const wo: WorkoutEntry = {
        id: `qa_gb_wo_${date}`, date, axis: 'body', title: 'Beginner Full Body', durationMinutes: 38, notes: 'Felt less awkward than week 1.', isBenchmarkAttempt: false, supportingFactIds: [`qa_gb_fact_${date}`], createdAt: isoAt(date, 19),
        exercises: [{ name: 'Goblet squat', kind: 'strength', sets: 3, reps: 10, weight: 10 + Math.floor((11 - d) / 4) * 2 }, { name: 'Lat pulldown', kind: 'strength', sets: 3, reps: 10, weight: 25 }],
      };
      ds.gymSessions.push(wo);
      ds.facts.push({ id: `qa_gb_fact_${date}`, type: 'body.workout.logged', localDate: date, objectId: wo.id, value: 38, createdAt: wo.createdAt });
    }
  }
  return ds;
}

function buildSeriousLifter(today: string): QaPersonaDataset {
  const ds = emptyDataset('serious_lifter');
  baseOnboarded(ds, today, 'tracks progressive overload and protein cleanly');
  ds.settings.push(
    { id: 'bodyNutritionTargets', key: 'bodyNutritionTargets', value: { calories: 2200, protein: 150, carbs: 220, fat: 70, fiber: 32, sodium: 2300 } },
    { id: 'bodyHideNutritionNumbers', key: 'bodyHideNutritionNumbers', value: false },
    { id: 'bodySavedMeals', key: 'bodySavedMeals', value: [
      { title: 'Whey + oats + banana', meal: 'Breakfast', serving: '1 bowl', calories: 460, protein: 35, carbs: 62, fat: 8, fiber: 6, sodium: 180 },
      { title: 'Chicken breast, rice & veggies', meal: 'Lunch', serving: '220g chicken · 1 cup rice', calories: 610, protein: 52, carbs: 64, fat: 14, fiber: 6, sodium: 520 },
      { title: 'Paneer bhurji + 2 roti', meal: 'Dinner', serving: '180g paneer · 2 roti', calories: 590, protein: 38, carbs: 42, fat: 29, fiber: 6, sodium: 480 },
    ] },
  );
  ds.dimensions.push({ id: 'dim_sl_perf', label: 'Strength & Cut' });
  ds.goals.push({
    id: 'qa_sl_goal', title: '12-week lean cut while holding bench & squat', domain: 'body', dimensionIds: ['dim_sl_perf'], status: 'active',
    outcomeMetric: { unit: 'kg BW', baseline: 78.4, target: 73.5 },
    targets: [{ id: 'qsl_1', text: 'Hit 150g protein 25 days this month', completed: false }],
  });
  ds.goalObservations.push(
    { id: 'qa_sl_obs1', goalId: 'qa_sl_goal', localDate: subtractDays(today, 14), recordedAt: isoAt(subtractDays(today, 14), 7), text: 'Morning weigh-in', value: 78.4, unit: 'kg BW', source: 'self_reported' },
    { id: 'qa_sl_obs2', goalId: 'qa_sl_goal', localDate: subtractDays(today, 7), recordedAt: isoAt(subtractDays(today, 7), 7), text: 'Steady pace, strength held', value: 77.6, unit: 'kg BW', source: 'self_reported' },
    { id: 'qa_sl_obs3', goalId: 'qa_sl_goal', localDate: subtractDays(today, 1), recordedAt: isoAt(subtractDays(today, 1), 7), text: 'New bench top set', value: 76.9, unit: 'kg BW', source: 'self_reported' },
  );
  const created = subtractDays(today, 21);
  const habits: HabitRecord[] = [
    { id: 'qa_sl_prot', name: 'Hit 150g protein target', domain: 'body', dimensionIds: ['dim_sl_perf'], status: 'active', frequency: { type: 'daily' }, reminderEnabled: true, reminderTime: '20:00', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_sl_lift', name: 'Strength session 60 min', domain: 'body', dimensionIds: ['dim_sl_perf'], status: 'active', frequency: { type: 'weekly', days: [1, 2, 4, 5] }, reminderEnabled: true, reminderTime: '07:00', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_sl_steps', name: '10000 steps', domain: 'body', dimensionIds: ['dim_sl_perf'], status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 7), createdLocalDate: created },
  ];
  ds.habits.push(...habits);
  ds.relations.push(goalActionRelation('qa_sl_goal', 'qa_sl_prot'), goalActionRelation('qa_sl_goal', 'qa_sl_lift'));
  ds.logs.push({ id: 'qa_sl_pr_1', date: subtractDays(today, 2), axis: 'body', type: 'personal_record', title: 'Barbell bench press 5RM', detail: '82.5 kg × 5 clean reps' });
  for (let d = 17; d >= 0; d--) {
    const date = subtractDays(today, d);
    for (const [i, h] of habits.entries()) {
      if (!isActionDue(h, date)) continue;
      const status: OccurrenceRecord['status'] = d === 0 ? 'expected' : ((d + i) % 8 === 0 ? 'unknown' : 'completed');
      ds.occurrences.push({ id: `qa_occ_${h.id}_${date}`, habitId: h.id, scheduledFor: date, status, completedAt: status === 'completed' ? isoAt(date, 8 + i) : null, attribution: { primary: h.domain } });
    }
    const weekday = new Date(`${date}T12:00:00`).getDay();
    if (d > 0 && [1, 2, 4, 5].includes(weekday)) {
      const week = Math.floor((17 - d) / 7);
      const wo: WorkoutEntry = {
        id: `qa_sl_wo_${date}`, date, axis: 'body', title: weekday % 2 === 1 ? 'Upper Power' : 'Lower Power', durationMinutes: 60, notes: 'Clean bar speed.', isBenchmarkAttempt: d === 2, supportingFactIds: [`qa_sl_fact_${date}`], createdAt: isoAt(date, 7),
        exercises: weekday % 2 === 1
          ? [{ name: 'Barbell bench press', kind: 'strength', sets: 4, reps: 5, weight: 77.5 + week * 2.5 }, { name: 'Weighted pull-up', kind: 'strength', sets: 3, reps: 6, weight: 10 + week * 2.5 }]
          : [{ name: 'Barbell squat', kind: 'strength', sets: 4, reps: 5, weight: 100 + week * 2.5 }, { name: 'Romanian deadlift', kind: 'strength', sets: 3, reps: 8, weight: 90 + week * 2.5 }],
      };
      ds.gymSessions.push(wo);
      ds.facts.push({ id: `qa_sl_fact_${date}`, type: 'body.workout.logged', localDate: date, objectId: wo.id, value: 60, createdAt: wo.createdAt });
    }
    if (d <= 3) {
      ds.logs.push(
        { id: `qa_sl_m1_${date}`, date, axis: 'body', type: 'meal', title: 'Whey + oats + banana', meal: 'Breakfast', serving: '1 bowl', calories: 460, protein: 35, carbs: 62, fat: 8, fiber: 6, sodium: 180, createdAt: isoAt(date, 9) },
        { id: `qa_sl_m2_${date}`, date, axis: 'body', type: 'meal', title: 'Chicken breast, rice & veggies', meal: 'Lunch', serving: '220g chicken', calories: 610, protein: 52, carbs: 64, fat: 14, fiber: 6, sodium: 520, createdAt: isoAt(date, 13) },
      );
    }
  }
  return ds;
}

function buildCaregiver(today: string): QaPersonaDataset {
  const ds = emptyDataset('caregiver');
  baseOnboarded(ds, today, 'protects small daily energy pockets while caring for family');
  ds.settings.push({ id: 'bodyHideNutritionNumbers', key: 'bodyHideNutritionNumbers', value: true });
  ds.dimensions.push({ id: 'dim_cg_rhythm', label: 'Meal Rhythm' }, { id: 'dim_cg_pockets', label: 'Small Pockets' });
  ds.goals.push({ id: 'qa_cg_goal', title: 'Stop skipping lunch & move in 10-min pockets', domain: 'body', dimensionIds: ['dim_cg_rhythm', 'dim_cg_pockets'], status: 'active', why: 'Skipping lunch always ends in exhausting 5 PM sugar cravings.' });
  const created = subtractDays(today, 10);
  const habits: HabitRecord[] = [
    { id: 'qa_cg_lunch', name: 'Eat a real lunch before 2 PM', domain: 'body', dimensionIds: ['dim_cg_rhythm'], status: 'active', frequency: { type: 'daily' }, cue: 'Sit down before clearing everyone’s plates', tinyVersion: 'Half plate of dal-roti & curd', reminderEnabled: true, reminderTime: '13:30', createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_cg_pocket', name: '10 min terrace walk after lunch', domain: 'body', dimensionIds: ['dim_cg_pockets'], status: 'active', frequency: { type: 'daily' }, tinyVersion: '5 min stretching in kitchen', createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_cg_iron', name: 'Include iron & protein food daily', domain: 'body', dimensionIds: ['dim_cg_rhythm'], status: 'active', frequency: { type: 'daily' }, tinyVersion: 'Handful of dates + roasted chana', createdAt: isoAt(created, 8), createdLocalDate: created },
    { id: 'qa_cg_water', name: 'Drink 2 L water', domain: 'body', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 8), createdLocalDate: created },
  ];
  ds.habits.push(...habits);
  ds.routines.push({ id: 'qa_rt_cg', title: 'My Daily Energy Anchor', actionIds: ['qa_cg_lunch', 'qa_cg_pocket', 'qa_cg_iron'], timeWindow: 'afternoon', status: 'active' });
  for (let d = 9; d >= 0; d--) {
    const date = subtractDays(today, d);
    for (const [i, h] of habits.entries()) {
      const status: OccurrenceRecord['status'] = d === 0 ? 'expected' : ((d + i) % 4 === 0 ? 'unknown' : 'completed');
      const tiny = status === 'completed' && d % 3 === 0;
      ds.occurrences.push({ id: `qa_occ_${h.id}_${date}`, habitId: h.id, scheduledFor: date, status, completedAt: status === 'completed' ? isoAt(date, 14) : null, ...(status === 'completed' ? { completionVersion: tiny ? 'tiny' : 'full', completionVersionText: tiny ? h.tinyVersion ?? null : null } : {}), attribution: { primary: h.domain } });
    }
  }
  return ds;
}

function buildGentleRecovery(today: string): QaPersonaDataset {
  const ds = emptyDataset('gentle_recovery');
  baseOnboarded(ds, today, 'rebuilds energy gently with zero deficit or streak pressure');
  ds.settings.push({ id: 'bodyHideNutritionNumbers', key: 'bodyHideNutritionNumbers', value: true });
  ds.dimensions.push({ id: 'dim_gr_calm', label: 'Calm Recovery' });
  ds.goals.push({
    id: 'qa_gr_goal', title: 'Doctor-aligned walk, sleep & low-sugar rhythm', domain: 'body', dimensionIds: ['dim_gr_calm'], status: 'active',
    why: 'Steady low-impact rhythm for 90 days before next follow-up.',
    desiredOutcome: 'Consistent gentle walks, 7.5 h sleep, and lower afternoon sugar spikes.',
  });
  ds.goalObservations.push({ id: 'qa_gr_obs1', goalId: 'qa_gr_goal', localDate: subtractDays(today, 3), recordedAt: isoAt(subtractDays(today, 3), 21), text: 'Less afternoon bloating this week after cutting packaged juice', source: 'self_reported' });
  const created = subtractDays(today, 14);
  const habits: HabitRecord[] = [
    { id: 'qa_gr_walk', name: 'Gentle walk 20 min after lunch', domain: 'body', dimensionIds: ['dim_gr_calm'], status: 'active', frequency: { type: 'daily' }, tinyVersion: '10 min easy stroll indoors', createdAt: isoAt(created, 9), createdLocalDate: created },
    { id: 'qa_gr_sugar', name: 'Skip refined sugar drinks', domain: 'body', dimensionIds: ['dim_gr_calm'], status: 'active', frequency: { type: 'daily' }, tinyVersion: 'Swap one sweet cup for plain tea', createdAt: isoAt(created, 9), createdLocalDate: created },
    { id: 'qa_gr_sleep', name: 'Sleep 7.5 h', domain: 'body', dimensionIds: ['dim_gr_calm'], status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 9), createdLocalDate: created },
    { id: 'qa_gr_water', name: 'Drink 2 L water', domain: 'body', status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 9), createdLocalDate: created },
  ];
  ds.habits.push(...habits);
  for (let d = 11; d >= 0; d--) {
    const date = subtractDays(today, d);
    for (const [i, h] of habits.entries()) {
      const status: OccurrenceRecord['status'] = d === 0 ? 'expected' : (d % 5 === 0 ? 'excused' : (d + i) % 6 === 0 ? 'unknown' : 'completed');
      ds.occurrences.push({ id: `qa_occ_${h.id}_${date}`, habitId: h.id, scheduledFor: date, status, reason: status === 'excused' ? 'rest_day' : null, completedAt: status === 'completed' ? isoAt(date, 15) : null, attribution: { primary: h.domain } });
    }
    ds.logs.push({ id: `qa_gr_sleep_${date}`, date, axis: 'body', type: 'sleep', amount: 7.4, unit: 'hours', createdAt: isoAt(date, 8) });
  }
  return ds;
}

function buildSportAthlete(today: string): QaPersonaDataset {
  const ds = emptyDataset('sport_athlete');
  baseOnboarded(ds, today, 'trains for stamina, court speed, and pain-free joints');
  ds.dimensions.push({ id: 'dim_sa_sport', label: 'Court & Run' });
  ds.goals.push({
    id: 'qa_sa_goal', title: 'Run a strong 5K & play badminton 3x/wk', domain: 'body', dimensionIds: ['dim_sa_sport'], status: 'active',
    outcomeMetric: { unit: 'min (5K)', baseline: 34.5, target: 29.0 },
  });
  ds.goalObservations.push(
    { id: 'qa_sa_o1', goalId: 'qa_sa_goal', localDate: subtractDays(today, 12), recordedAt: isoAt(subtractDays(today, 12), 8), text: 'First timed 5K', value: 33.2, unit: 'min (5K)', source: 'self_reported' },
    { id: 'qa_sa_o2', goalId: 'qa_sa_goal', localDate: subtractDays(today, 4), recordedAt: isoAt(subtractDays(today, 4), 8), text: 'Even splits on park loop', value: 31.4, unit: 'min (5K)', source: 'self_reported' },
  );
  const created = subtractDays(today, 16);
  const habits: HabitRecord[] = [
    { id: 'qa_sa_mob', name: 'Ankle & knee warm-up 10 min', domain: 'body', dimensionIds: ['dim_sa_sport'], status: 'active', frequency: { type: 'weekly', days: [1, 3, 5, 6] }, tinyVersion: '5 min calf & ankle circles', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_sa_run', name: 'Easy run 4 km', domain: 'body', dimensionIds: ['dim_sa_sport'], status: 'active', frequency: { type: 'weekly', days: [2, 6] }, tinyVersion: 'Walk-jog 15 min', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_sa_water', name: 'Drink 2.5 L water', domain: 'body', status: 'active', frequency: { type: 'daily' }, cue: 'With electrolytes after badminton', createdAt: isoAt(created, 7), createdLocalDate: created },
  ];
  ds.habits.push(...habits);
  for (let d = 13; d >= 0; d--) {
    const date = subtractDays(today, d);
    for (const [i, h] of habits.entries()) {
      if (!isActionDue(h, date)) continue;
      const status: OccurrenceRecord['status'] = d === 0 ? 'expected' : ((d + i) % 7 === 0 ? 'unknown' : 'completed');
      ds.occurrences.push({ id: `qa_occ_${h.id}_${date}`, habitId: h.id, scheduledFor: date, status, completedAt: status === 'completed' ? isoAt(date, 19) : null, attribution: { primary: h.domain } });
    }
    const weekday = new Date(`${date}T12:00:00`).getDay();
    if (d > 0 && [1, 3, 5].includes(weekday)) {
      const wo: WorkoutEntry = {
        id: `qa_sa_baddy_${date}`, date, axis: 'body', title: 'Badminton doubles session', durationMinutes: 75, notes: 'High rallies, knees felt solid.', isBenchmarkAttempt: false, supportingFactIds: [`qa_sa_fact_${date}`], createdAt: isoAt(date, 20),
        exercises: [{ name: 'Badminton', kind: 'cardio', sets: 0, reps: 0, weight: 0, durationMinutes: 75 }],
      };
      ds.gymSessions.push(wo);
      ds.facts.push({ id: `qa_sa_fact_${date}`, type: 'body.workout.logged', localDate: date, objectId: wo.id, value: 75, createdAt: wo.createdAt });
    }
  }
  return ds;
}

function buildLongevityPro(today: string): QaPersonaDataset {
  const ds = emptyDataset('longevity_pro');
  baseOnboarded(ds, today, 'invests in fiber, steps, strength twice weekly, and sleep');
  ds.settings.push({ id: 'bodyNutritionTargets', key: 'bodyNutritionTargets', value: { calories: 2050, protein: 95, carbs: 210, fat: 65, fiber: 35, sodium: 1800 } });
  ds.dimensions.push({ id: 'dim_lp_long', label: 'Longevity Basics' });
  ds.goals.push({
    id: 'qa_lp_goal', title: 'Bring HbA1c below 5.6 over next 90 days', domain: 'body', dimensionIds: ['dim_lp_long'], status: 'active',
    outcomeMetric: { unit: 'HbA1c %', baseline: 6.0, target: 5.5 },
    targets: [{ id: 'qlp_1', text: 'Average 30g+ fiber daily', completed: false }, { id: 'qlp_2', text: 'Strength train 2x/wk for 8 weeks', completed: false }],
  });
  ds.goalObservations.push(
    { id: 'qa_lp_o1', goalId: 'qa_lp_goal', localDate: subtractDays(today, 30), recordedAt: isoAt(subtractDays(today, 30), 9), text: 'Baseline lab report', value: 6.0, unit: 'HbA1c %', source: 'self_reported' },
    { id: 'qa_lp_o2', goalId: 'qa_lp_goal', localDate: subtractDays(today, 5), recordedAt: isoAt(subtractDays(today, 5), 9), text: 'Waist down 2 cm (next lab due in 60 days)', value: 91, unit: 'cm waist', source: 'self_reported' },
  );
  const created = subtractDays(today, 21);
  const habits: HabitRecord[] = [
    { id: 'qa_lp_steps', name: 'Walk 8000 steps', domain: 'body', dimensionIds: ['dim_lp_long'], status: 'active', frequency: { type: 'daily' }, tinyVersion: '10-min walk after dinner', reminderEnabled: true, reminderTime: '19:00', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_lp_str', name: 'Strength & back care 35 min', domain: 'body', dimensionIds: ['dim_lp_long'], status: 'active', frequency: { type: 'weekly', days: [2, 5] }, tinyVersion: 'Bird dog + wall sits 5 min', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_lp_fiber', name: 'Add vegetables/salad before dinner', domain: 'body', dimensionIds: ['dim_lp_long'], status: 'active', frequency: { type: 'daily' }, tinyVersion: '1 cucumber or bowl of sprouts', createdAt: isoAt(created, 7), createdLocalDate: created },
    { id: 'qa_lp_sleep', name: 'Sleep 7.5 h', domain: 'body', dimensionIds: ['dim_lp_long'], status: 'active', frequency: { type: 'daily' }, createdAt: isoAt(created, 7), createdLocalDate: created },
  ];
  ds.habits.push(...habits);
  for (let d = 14; d >= 0; d--) {
    const date = subtractDays(today, d);
    for (const [i, h] of habits.entries()) {
      if (!isActionDue(h, date)) continue;
      const status: OccurrenceRecord['status'] = d === 0 ? 'expected' : ((d + i) % 6 === 0 ? 'unknown' : 'completed');
      ds.occurrences.push({ id: `qa_occ_${h.id}_${date}`, habitId: h.id, scheduledFor: date, status, completedAt: status === 'completed' ? isoAt(date, 20) : null, attribution: { primary: h.domain } });
    }
    const weekday = new Date(`${date}T12:00:00`).getDay();
    if (d > 0 && (weekday === 2 || weekday === 5)) {
      const wo: WorkoutEntry = {
        id: `qa_lp_wo_${date}`, date, axis: 'body', title: 'Joint-friendly strength & core', durationMinutes: 35, notes: 'Zero lower back stiffness.', isBenchmarkAttempt: false, supportingFactIds: [`qa_lp_fact_${date}`], createdAt: isoAt(date, 7),
        exercises: [{ name: 'Goblet squat', kind: 'strength', sets: 3, reps: 10, weight: 14 }, { name: 'Bird dog', kind: 'bodyweight', sets: 3, reps: 10, weight: 0 }],
      };
      ds.gymSessions.push(wo);
      ds.facts.push({ id: `qa_lp_fact_${date}`, type: 'body.workout.logged', localDate: date, objectId: wo.id, value: 35, createdAt: wo.createdAt });
    }
  }
  return ds;
}

export function buildQaPersonaRecords(personaId: QaPersonaId, today = localDateStr()): QaPersonaDataset {
  switch (personaId) {
    case 'fresh': return emptyDataset('fresh');
    case 'student': return buildStudent(today);
    case 'sugar_reset': return buildSugarReset(today);
    case 'home_walker': return buildHomeWalker(today);
    case 'hostel_student': return buildHostelStudent(today);
    case 'gym_beginner': return buildGymBeginner(today);
    case 'serious_lifter': return buildSeriousLifter(today);
    case 'caregiver': return buildCaregiver(today);
    case 'gentle_recovery': return buildGentleRecovery(today);
    case 'sport_athlete': return buildSportAthlete(today);
    case 'longevity_pro': return buildLongevityPro(today);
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
    return true;
  });
  notifyActivityChanged();
}

export async function resetDemoToOnboarding(): Promise<void> {
  await seedQaPersona('fresh');
}
