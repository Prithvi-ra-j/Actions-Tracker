import * as discipline from './disciplineEngine';
import * as knowledge from './knowledgeEngine';
import * as body from './bodyEngine';
import * as strategy from './strategyEngine';
// FUTURE USE (hidden — undecided whether to add Creation / Connection yet; not dead code):
// import * as creativity from './creativityEngine';
// import * as social from './socialEngine';
import { getEffectiveFacts } from './effectiveFacts';
import { localDateStr } from './dateHelpers';

const engines = { body, knowledge, strategy /* , creativity, social */ };

export function computeEvidenceScores({ habits, occurrences, facts, learnings, books, restDays, attributes, period }) {
  const habitById = new Map(habits.map(habit => [habit.id, habit]));
  const rest = new Set(restDays);
  for (const occurrence of occurrences) {
    if (occurrence.reason === 'rest_day') rest.add(occurrence.scheduledFor.split('T')[0]);
  }
  const start = localDateStr(new Date(period.start));
  const end = localDateStr(new Date(period.end));
  const effectiveFacts = getEffectiveFacts(facts);
  const scores = {};
  // FUTURE USE (hidden — undecided whether to add yet; not dead code): 'creativity', 'social'
  for (const axis of ['body', 'knowledge', 'strategy', 'discipline']) {
    const attribute = attributes[axis];
    if (!attribute || attribute.paused || attribute.status !== 'Calibrated') {
      scores[axis] = null;
      continue;
    }
    try {
      let signals;
      let engine;
      if (axis === 'discipline') {
        engine = discipline;
        const relevant = occurrences.filter(occurrence => {
          const date = occurrence.scheduledFor?.split('T')[0];
          const habit = habitById.get(occurrence.habitId);
          const attribution = occurrence.attribution || { primary: habit?.domain, secondary: habit?.secondaryDomain };
          return date >= start && date <= end && !rest.has(date) && attribution.primary === axis && !attribution.secondary;
        });
        signals = discipline.collectSignals(relevant);
      } else {
        engine = engines[axis];
        const relevantFacts = effectiveFacts.filter(fact => fact.occurredAt >= period.start && fact.occurredAt <= period.end && fact.meta?.domain === axis && !fact.meta?.secondaryDomain);
        signals = axis === 'knowledge'
          ? knowledge.collectSignals({ facts: relevantFacts, learnings: learnings.filter(item => item.tags?.[0]?.toLowerCase() === 'knowledge'), books: books.filter(item => item.domain === 'knowledge' && !item.secondaryDomain) })
          : engine.collectSignals({ facts: relevantFacts });
      }
      const projection = engine.calculateScore(signals, period);
      scores[axis] = projection.coverage >= 0.8 && projection.confidence >= 0.7 && projection.components?.length > 0 && !projection.warnings?.some(warning => warning.startsWith('low_coverage') || warning.includes('pipeline_error')) && Number.isFinite(projection.value)
        ? projection.value : null;
    } catch {
      scores[axis] = null;
    }
  }
  return scores;
}