import { GrowthAttribute } from './baselineEngine';

export function computeEvidenceScores(input: {
  habits: Record<string, unknown>[];
  occurrences: Record<string, unknown>[];
  facts: Record<string, unknown>[];
  learnings: Record<string, unknown>[];
  books: Record<string, unknown>[];
  restDays: string[];
  attributes: Record<string, GrowthAttribute>;
  period: { start: string; end: string };
}): Record<string, number | null>;