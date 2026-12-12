export type GrowthAttribute = {
  axis: string;
  status: 'Calibrating' | 'Provisional' | 'Calibrated';
  activeDays: number;
  activeWeeks: number;
  lifetime: number;
  recorded: number;
  completed: number;
  notes: number;
  milestones: number;
  baseline: number | null;
  momentum: 'Building' | 'Steady' | 'Resting' | null;
  paused: boolean;
  updatingHabits: { id: string; name: string; activeDays: number }[];
  recentItems: { date: string; name: string; weight: number }[];
};

export type GrowthOverview = {
  attributes: Record<string, GrowthAttribute>;
  calendar: { date: string; count: number; rest: boolean }[];
  recentCount: number;
  previousCount: number;
  firstActivityDate: string | null;
};

export function computeGrowthOverview(input: {
  habits: Record<string, unknown>[];
  occurrences: Record<string, unknown>[];
  logs: Record<string, unknown>[];
  facts?: Record<string, unknown>[];
  goals?: Record<string, unknown>[];
  restDay?: string | null;
  restDays?: string[];
  calibration?: Record<string, unknown>;
  today: string;
  startedOn?: string | null;
}): GrowthOverview;