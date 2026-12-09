export type QuickLogKind = 'run' | 'walk' | 'reading' | 'sleep' | 'water' | 'workout' | 'meal' | 'note';

export type ParsedQuickLog = {
  kind: QuickLogKind;
  label: string;
  value: number | null;
  unit: string | null;
  summary: string;
  raw: string;
};

type Rule = { kind: QuickLogKind; label: string; test: RegExp; unit: string | null };

const RULES: Rule[] = [
  { kind: 'run', label: 'Run', test: /\b(ran|run|running|jog|jogged)\b/, unit: 'km' },
  { kind: 'walk', label: 'Walk', test: /\b(walk|walked|walking)\b/, unit: 'km' },
  { kind: 'reading', label: 'Reading', test: /\b(read|reading|page|pages)\b/, unit: 'pages' },
  { kind: 'sleep', label: 'Sleep', test: /\b(slept|sleep)\b/, unit: 'h' },
  { kind: 'water', label: 'Water', test: /\b(drank|water)\b/, unit: 'ml' },
  { kind: 'workout', label: 'Workout', test: /\b(lift|lifted|gym|workout|trained)\b/, unit: 'min' },
  { kind: 'meal', label: 'Meal', test: /\b(ate|breakfast|lunch|dinner|snack|meal)\b/, unit: null },
];

export function parseQuickLog(input: string): ParsedQuickLog {
  const raw = input.trim();
  const text = raw.toLowerCase();
  if (!text) return { kind: 'note', label: 'Note', value: null, unit: null, summary: '—', raw };
  const rule = RULES.find(candidate => candidate.test.test(text));
  if (!rule) return { kind: 'note', label: 'Note', value: null, unit: null, summary: `Note · ${raw.slice(0, 22)}`, raw };
  const match = text.match(/(\d+(?:\.\d+)?)\s*(km|k|m|l|ml|h|hr|hrs|min|mins|pages?)?\b/);
  let value = match ? Number(match[1]) : null;
  if (match && value !== null) {
    const unit = match[2];
    if (rule.kind === 'water' && unit === 'l') value *= 1000;
    if (rule.kind === 'workout' && (unit === 'h' || unit === 'hr' || unit === 'hrs')) value *= 60;
    if (rule.kind === 'sleep' && (unit === 'min' || unit === 'mins')) value = Math.round(value / 60 * 10) / 10;
    if ((rule.kind === 'run' || rule.kind === 'walk') && unit === 'm') value /= 1000;
  }
  return { kind: rule.kind, label: rule.label, value, unit: rule.unit, summary: `${rule.label}${value !== null && rule.unit ? ` · ${value} ${rule.unit}` : ''}`, raw };
}