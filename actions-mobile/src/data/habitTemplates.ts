export type StarterHabit = {
  name: string;
  domain: 'body' | 'discipline' | 'knowledge' | 'social' | 'creativity' | 'strategy';
  timeSlot: string;
  tinyVersion: string;
};

export const STARTER_HABITS: StarterHabit[] = [
  { name: 'Morning walk', domain: 'body', timeSlot: '07:30', tinyVersion: 'Put on walking shoes' },
  { name: 'Plan the day', domain: 'discipline', timeSlot: '08:00', tinyVersion: 'Write one priority' },
  { name: 'Read ten pages', domain: 'knowledge', timeSlot: '21:30', tinyVersion: 'Read one page' },
  { name: 'Send one check-in', domain: 'social', timeSlot: '18:00', tinyVersion: 'Write a single line' },
  { name: 'Make something', domain: 'creativity', timeSlot: '19:00', tinyVersion: 'Create for five minutes' },
  { name: 'Review one decision', domain: 'strategy', timeSlot: '20:30', tinyVersion: 'Write one sentence' },
];
