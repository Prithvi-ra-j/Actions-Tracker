export type StarterHabit = {
  name: string;
  // FUTURE USE (hidden — undecided whether to add yet; not dead code): | 'creativity' | 'social'
  domain: 'body' | 'knowledge' | 'strategy';
  timeSlot: string;
  tinyVersion: string;
};

export const STARTER_HABITS: StarterHabit[] = [
  { name: 'Morning walk', domain: 'body', timeSlot: '07:30', tinyVersion: 'Put on walking shoes' },
  { name: 'Plan the day', domain: 'strategy', timeSlot: '08:00', tinyVersion: 'Write one priority' },
  { name: 'Read ten pages', domain: 'knowledge', timeSlot: '21:30', tinyVersion: 'Read one page' },
  { name: 'Review one decision', domain: 'strategy', timeSlot: '20:30', tinyVersion: 'Write one sentence' },
];
