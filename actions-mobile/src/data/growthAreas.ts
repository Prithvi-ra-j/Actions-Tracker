// FUTURE USE: 'creativity' (Creation) and 'social' (Connection) are hidden/commented out
// because we are not sure whether to add them yet. Not dead code — restore together with
// creativityEngine.js / socialEngine.js and the matching commented entries if shipped.
export type GrowthAreaKey = 'body' | 'knowledge' | 'strategy'; // | 'creativity' | 'social'

export type GrowthArea = {
  key: GrowthAreaKey;
  label: string;
};

export const GROWTH_AREAS: readonly GrowthArea[] = [
  { key: 'body', label: 'Vitality' },
  { key: 'strategy', label: 'Clarity' },
  { key: 'knowledge', label: 'Intellect' },
  // FUTURE USE (hidden — undecided whether to add yet; not dead code):
  // { key: 'creativity', label: 'Creation' },
  // { key: 'social', label: 'Connection' },
] as const;

export const ACTIVE_GROWTH_AREAS = GROWTH_AREAS;
