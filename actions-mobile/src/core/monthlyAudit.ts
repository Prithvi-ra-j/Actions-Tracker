import { getAIProviderConfig, requestAIJson } from './aiProvider';
import { localDateStr, subtractDays } from './dateHelpers';
import { factsRepository, goalsRepository, habitsRepository } from '../db/launchRepositories';
import type { AuditRecord } from '../db/launchRepositories';
import { loadGrowthOverview } from '../db/growthOverview';
import { validateAuditResponse } from './auditValidation';

export async function runMonthlyAudit(): Promise<AuditRecord> {
  const config = await getAIProviderConfig();
  if (!config.configured) throw new Error('Set up an AI provider in Settings before running an audit.');

  const endDate = localDateStr();
  const startDate = subtractDays(endDate, 29);
  const start = new Date(`${startDate}T00:00:00`).toISOString();
  const end = new Date(`${endDate}T23:59:59.999`).toISOString();
  const [facts, goals, habits, overview] = await Promise.all([
    factsRepository.getAll(),
    goalsRepository.getAll(),
    habitsRepository.getAll(),
    loadGrowthOverview(),
  ]);
  const evidence = facts
    .filter(fact => typeof fact.localDate === 'string' && fact.localDate >= startDate && fact.localDate <= endDate)
    .sort((first, second) => String(first.localDate).localeCompare(String(second.localDate)))
    .slice(-200)
    .map(fact => ({
      id: fact.id,
      type: fact.type,
      date: fact.localDate,
      value: fact.value ?? null,
      domain: fact.domain ?? null,
    }));
  const evidenceIds = new Set(evidence.map(fact => fact.id));
  const context = {
    period: { start, end },
    scores: overview.scores,
    activeGoals: goals.filter(goal => goal.status === 'active').map(goal => ({ id: goal.id, title: goal.title, domain: goal.domain })),
    activeHabits: habits.filter(habit => habit.status === 'active').map(habit => ({ id: habit.id, name: habit.name, domain: habit.domain })),
    recentEvidence: evidence,
  };
  const response = await requestAIJson([
    {
      role: 'system',
      content: 'You are generating a monthly personal activity audit. Base every factual claim only on the supplied data. Return one JSON object with period {start,end}, domains:string[], scoreChanges:[{domain,previous,current,delta}], wins:string[], failures:string[], contradictions:string[], patterns:string[], risks:string[], recommendations:string[], nextPeriodFocus:string[], and supportingEvidenceIds:string[]. Only cite IDs from recentEvidence. Set scoreChanges to an empty array when the supplied data cannot support a comparison. Be balanced, specific, and non-judgmental.',
    },
    { role: 'user', content: JSON.stringify(context) },
  ]);
  const validated = validateAuditResponse(response, evidenceIds, { start, end });
  const record: AuditRecord = {
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    ...validated,
    analysisVersion: 'expo-1',
    createdAt: new Date().toISOString(),
    findingStates: {},
  };
  return record;
}
