export const COPY = {
  appName: 'Actions',
  today: 'Today',
  progress: 'Progress',
  chapters: 'Chapters',
  body: 'Body',
  vitality: 'Vitality',
  intellect: 'Intellect',
  clarity: 'Clarity',
  // FUTURE USE (hidden — undecided whether to add Creation / Connection yet; not dead code):
  // creation: 'Creation',
  // connection: 'Connection',
  saveHabit: 'Save habit',
  newHabit: 'New habit',
  saveGoal: 'Save goal',
  newGoal: 'New goal',
  saveLearning: 'Save learning',
  saveWorkout: 'Save workout',
  reminderTitle: 'Actions',
  reminderBody: 'You have an action planned.',
  quietHours: '22:00 - 07:00',
  onboarding: {
    headline: 'Make progress on what matters to you.',
    subline: 'Organize your goals, routines and actions. See your progress over time.',
  },
  todayCopy: {
    allDone: 'Your scheduled actions are complete.',
    notScheduled: 'Nothing scheduled today',
    noOpen: 'No open check-ins today',
    restDay: 'Rest day',
    arrivedLogged: 'Your first action is logged.',
    arrivedReady: 'Your plan is ready.',
  },
  restReasons: ['Tired', 'Busy', 'Sore', 'Resting'] as const,
} as const;

export function scheduledCompletion(completed: number, scheduled: number, locale?: string) {
  const format = new Intl.NumberFormat(locale);
  const count = `${format.format(completed)} of ${format.format(scheduled)}`;
  return {
    compact: `${count} done`,
    full: `${count} scheduled ${scheduled === 1 ? 'action' : 'actions'} completed`,
  };
}
