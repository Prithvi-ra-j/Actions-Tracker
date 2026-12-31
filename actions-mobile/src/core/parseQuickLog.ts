export type QuickLogKind = 'run' | 'walk' | 'reading' | 'sleep' | 'water' | 'workout' | 'meal' | 'note';

export type ParsedQuickLog = {
  kind: QuickLogKind;
  label: string;
  value: number | null;
  unit: string | null;
  summary: string;
  raw: string;
  ambiguous?: boolean;
  needsUnit?: boolean;
};

type Rule = {
  kind: QuickLogKind;
  label: string;
  test: RegExp;
  unit: string | null;
  acceptedUnits: string[];
};

const RULES: Rule[] = [
  { kind: 'run', label: 'Run', test: /\b(ran|run|running|jog|jogged)\b/, unit: 'km', acceptedUnits: ['km', 'k', 'm', 'min', 'mins', 'h', 'hr', 'hrs'] },
  { kind: 'walk', label: 'Walk', test: /\b(walk|walked|walking)\b/, unit: 'km', acceptedUnits: ['km', 'k', 'm', 'min', 'mins', 'h', 'hr', 'hrs'] },
  { kind: 'reading', label: 'Learning', test: /\b(read|reading|page|pages|studied|study|learned|practiced|practised)\b/, unit: 'pages', acceptedUnits: ['page', 'pages', 'min', 'mins'] },
  { kind: 'sleep', label: 'Sleep', test: /\b(slept|sleep)\b/, unit: 'h', acceptedUnits: ['h', 'hr', 'hrs', 'min', 'mins'] },
  { kind: 'water', label: 'Water', test: /\b(drank|water|hydrated|paani)\b/, unit: 'ml', acceptedUnits: ['l', 'ml', 'glass', 'glasses', 'cup', 'cups'] },
  { kind: 'workout', label: 'Workout', test: /\b(lift|lifted|gym|workout|trained|exercise|exercised)\b/, unit: 'min', acceptedUnits: ['min', 'mins', 'h', 'hr', 'hrs'] },
  { kind: 'meal', label: 'Meal', test: /\b(ate|had|breakfast|lunch|dinner|snack|meal|khaya)\b/, unit: null, acceptedUnits: [] },
];

function extractValueForRule(text: string, rule: Rule): { value: number; unit: string | null; needsUnit?: boolean } | null {
  if (!rule.unit) return null;
  const keywordMatch = text.match(rule.test);
  if (!keywordMatch || keywordMatch.index === undefined) return null;
  const matches = [...text.matchAll(/(^|[\s(])(-?)(\d+(?:\.\d+)?)\s*(km|k|m|l|ml|glasses|glass|cups|cup|h|hr|hrs|min|mins|pages?)?\b/g)];
  const candidates = matches
    .filter(match => {
      const sign = match[2];
      const unit = match[4];
      if (sign === '-') return false;
      if (unit && !rule.acceptedUnits.includes(unit)) return false;
      return true;
    })
    .map(match => ({
      value: Number(match[3]),
      unit: match[4] ?? '',
      distance: Math.abs((match.index ?? 0) - keywordMatch.index!),
    }))
    .filter(item => Number.isFinite(item.value) && item.value >= 0)
    .sort((a, b) => a.distance - b.distance);

  const chosen = candidates[0];
  if (!chosen) return null;
  if (!chosen.unit && (rule.kind === 'run' || rule.kind === 'walk')) {
    return { value: chosen.value, unit: null, needsUnit: true };
  }
  let value = chosen.value;
  let unit = rule.unit;

  if (rule.kind === 'water') {
    if (chosen.unit === 'l') value *= 1000;
    if (chosen.unit === 'glass' || chosen.unit === 'glasses' || chosen.unit === 'cup' || chosen.unit === 'cups') value *= 250;
  } else if (rule.kind === 'workout') {
    if (chosen.unit === 'h' || chosen.unit === 'hr' || chosen.unit === 'hrs') value *= 60;
  } else if (rule.kind === 'sleep') {
    if (chosen.unit === 'min' || chosen.unit === 'mins') value = Math.round(value / 60 * 10) / 10;
  } else if (rule.kind === 'run' || rule.kind === 'walk') {
    if (chosen.unit === 'm') value /= 1000;
    else if (chosen.unit === 'min' || chosen.unit === 'mins') unit = 'min';
    else if (chosen.unit === 'h' || chosen.unit === 'hr' || chosen.unit === 'hrs') {
      value *= 60;
      unit = 'min';
    }
  } else if (rule.kind === 'reading') {
    if (chosen.unit === 'min' || chosen.unit === 'mins') unit = 'min';
  }

  return { value, unit };
}

export function parseQuickLog(input: string): ParsedQuickLog {
  const raw = input.trim();
  const text = raw.toLowerCase();
  if (!text) return { kind: 'note', label: 'Note', value: null, unit: null, summary: '—', raw };
  const matchedRules = RULES.filter(candidate => candidate.test.test(text));
  if (matchedRules.length === 0) {
    return { kind: 'note', label: 'Note', value: null, unit: null, summary: `Note · ${raw.slice(0, 22)}`, raw };
  }
  if (matchedRules.length > 1) {
    return {
      kind: 'note',
      label: 'Note',
      value: null,
      unit: null,
      summary: 'Note · multiple actions detected',
      ambiguous: true,
      raw,
    };
  }
  const rule = matchedRules[0]!;
  const extracted = extractValueForRule(text, rule);
  const value = extracted?.value ?? null;
  const unit = extracted ? extracted.unit : rule.unit;
  return {
    kind: rule.kind,
    label: rule.label,
    value,
    unit,
    summary: `${rule.label}${value !== null && unit ? ` · ${value} ${unit}` : extracted?.needsUnit ? ` · ${value} (choose km or min)` : ''}`,
    ...(extracted?.needsUnit ? { needsUnit: true } : {}),
    raw,
  };
}

/**
 * Splits multi-action voice/text sentences (e.g. "walked 30 mins and drank 500 ml water")
 * into individual parsed quick-log entries.
 */
export function parseQuickLogMany(input: string): ParsedQuickLog[] {
  const raw = input.trim();
  if (!raw) return [];
  const parts = raw
    .split(/\s*(?:,|;|\+|&|\band\b|\bthen\b)\s*/i)
    .map(part => part.trim())
    .filter(Boolean);
  if (parts.length <= 1) return [parseQuickLog(raw)];
  const parsed = parts.map(part => parseQuickLog(part));
  const meaningful = parsed.filter(item => item.kind !== 'note' || !item.ambiguous);
  return meaningful.length > 0 ? meaningful : [parseQuickLog(raw)];
}
