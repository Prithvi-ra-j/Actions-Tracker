export type GrowthAreaKey = 'body' | 'knowledge' | 'strategy' | 'creativity' | 'social';

export type GrowthArea = {
  key: GrowthAreaKey;
  label: string;
  comingSoon?: boolean;
};

export const GROWTH_AREAS: readonly GrowthArea[] = [
  { key: 'body', label: 'Vitality' },
  { key: 'knowledge', label: 'Intellect' },
  { key: 'strategy', label: 'Clarity' },
  { key: 'creativity', label: 'Creation', comingSoon: true },
  { key: 'social', label: 'Connection', comingSoon: true },
] as const;

export const ACTIVE_GROWTH_AREAS = GROWTH_AREAS.filter(area => !area.comingSoon);
