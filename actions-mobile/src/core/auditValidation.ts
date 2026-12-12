import type { AuditRecord } from '../db/launchRepositories';

const ARRAY_FIELDS = [
  'domains',
  'wins',
  'failures',
  'contradictions',
  'patterns',
  'risks',
  'recommendations',
  'nextPeriodFocus',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateAuditResponse(value: unknown, evidenceIds: Set<string>, period: { start: string; end: string }) {
  if (!isRecord(value)) throw new Error('Audit response must be an object.');
  for (const field of ARRAY_FIELDS) {
    if (!Array.isArray(value[field]) || !(value[field] as unknown[]).every(item => typeof item === 'string')) {
      throw new Error(`Audit response has an invalid ${field} list.`);
    }
  }
  if (!Array.isArray(value.scoreChanges) || !(value.scoreChanges as unknown[]).every(change =>
    isRecord(change) && typeof change.domain === 'string' &&
    typeof change.previous === 'number' && Number.isFinite(change.previous) &&
    typeof change.current === 'number' && Number.isFinite(change.current) &&
    typeof change.delta === 'number' && Number.isFinite(change.delta),
  )) {
    throw new Error('Audit response has invalid score changes.');
  }

  const citations = value.supportingEvidenceIds ?? [];
  if (!Array.isArray(citations) || !citations.every(id => typeof id === 'string' && evidenceIds.has(id))) {
    throw new Error('Audit response references evidence that is not available in this audit.');
  }

  return {
    period: isRecord(value.period) && typeof value.period.start === 'string' && typeof value.period.end === 'string'
      ? { start: value.period.start, end: value.period.end }
      : period,
    domains: value.domains as string[],
    scoreChanges: value.scoreChanges as AuditRecord['scoreChanges'],
    wins: value.wins as string[],
    failures: value.failures as string[],
    contradictions: value.contradictions as string[],
    patterns: value.patterns as string[],
    risks: value.risks as string[],
    recommendations: value.recommendations as string[],
    nextPeriodFocus: value.nextPeriodFocus as string[],
    supportingEvidenceIds: citations as string[],
  };
}
