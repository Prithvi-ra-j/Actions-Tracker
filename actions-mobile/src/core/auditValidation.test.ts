import { describe, expect, it } from 'vitest';
import { validateAuditResponse } from './auditValidation';

const period = { start: '2026-11-13T00:00:00.000Z', end: '2026-12-12T23:59:59.999Z' };
const validAudit = {
  domains: ['body'],
  scoreChanges: [{ domain: 'body', previous: 20, current: 25, delta: 5 }],
  wins: ['Three sessions logged.'],
  failures: [],
  contradictions: [],
  patterns: [],
  risks: [],
  recommendations: ['Keep a steady routine.'],
  nextPeriodFocus: ['Continue training.'],
  supportingEvidenceIds: ['fact_1'],
};

describe('validateAuditResponse', () => {
  it('accepts a structurally valid audit and binds evidence citations to available records', () => {
    expect(validateAuditResponse(validAudit, new Set(['fact_1']), period)).toMatchObject({
      period,
      wins: ['Three sessions logged.'],
      supportingEvidenceIds: ['fact_1'],
    });
  });

  it('rejects references to evidence not included in the audit context', () => {
    expect(() => validateAuditResponse(validAudit, new Set(), period))
      .toThrow('Audit response references evidence that is not available in this audit.');
  });

  it('rejects malformed score values', () => {
    expect(() => validateAuditResponse({ ...validAudit, scoreChanges: [{ domain: 'body', previous: NaN, current: 2, delta: 1 }] }, new Set(['fact_1']), period))
      .toThrow('Audit response has invalid score changes.');
  });

  it('rejects non-string finding arrays', () => {
    expect(() => validateAuditResponse({ ...validAudit, risks: [42] }, new Set(['fact_1']), period))
      .toThrow('Audit response has an invalid risks list.');
  });
});
