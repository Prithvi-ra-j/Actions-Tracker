export type HabitProofKind =
  | 'book_reading'
  | 'sleep'
  | 'distance'
  | 'hydration'
  | 'duration'
  | 'quantity'
  | 'simple';

export type HabitProofSpec = {
  kind: HabitProofKind;
  targetValue: number | null;
  unit: string | null;
  label: string;
  prompt: string;
  askBook?: boolean;
  askDuration?: boolean;
  quickSteps?: number[];
};

export type HabitProof = {
  kind: HabitProofKind;
  value?: number | null;
  unit?: string | null;
  targetValue?: number | null;
  bookId?: string;
  bookTitle?: string;
  previousPage?: number;
  currentPage?: number;
  durationMinutes?: number | null;
  note?: string;
  loggedAt: string;
};

function parseNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function buildSteps(target: number, deltas: readonly number[], min: number, max: number): number[] {
  const values = deltas
    .map(d => round1(target + d))
    .filter(v => v >= min && v <= max);
  return [...new Set(values)].sort((a, b) => a - b);
}

/**
 * Inspects a habit's name and cue to determine whether honest proof/context
 * should be collected before marking it complete (e.g. book + pages for reading,
 * actual hours for sleep, actual km/time for cardio).
 */
export function detectHabitProofSpec(name: string, cue?: string): HabitProofSpec {
  const text = `${name} ${cue ?? ''}`.toLowerCase();

  // 1. Reading / Book habits ("Read 10 pages", "Read before bed", "Finish 1 chapter")
  if (/\b(read|reading|book|books|pages?|chapters?|novel)\b/.test(text)) {
    const pagesMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:pages?|pgs?|pp)\b/);
    const minsMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:min|mins|minutes?)\b/);
    if (pagesMatch || !minsMatch) {
      const target = parseNumber(pagesMatch?.[1]) ?? null;
      return {
        kind: 'book_reading',
        targetValue: target,
        unit: 'pages',
        label: 'Reading proof',
        prompt: 'Which book, and how many pages?',
        askBook: true,
        quickSteps: target ? buildSteps(target, [-5, 0, 5, 10, 20], 1, 500) : [5, 10, 15, 20, 30],
      };
    }
    const target = parseNumber(minsMatch?.[1]) ?? null;
    return {
      kind: 'book_reading',
      targetValue: target,
      unit: 'min',
      label: 'Reading proof',
      prompt: 'Which book, and how long?',
      askBook: true,
      quickSteps: target ? buildSteps(target, [-10, -5, 0, 5, 15], 5, 240) : [10, 15, 20, 30, 45],
    };
  }

  // 2. Sleep habits ("Sleep 8 hours", "Sleep 7.5 hrs")
  if (/\b(sleep|asleep|slept|bedtime)\b/.test(text)) {
    const hrMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\b/);
    const target = parseNumber(hrMatch?.[1]) ?? 8;
    return {
      kind: 'sleep',
      targetValue: target,
      unit: 'h',
      label: 'Sleep check',
      prompt: `How many hours did you actually sleep?`,
      quickSteps: buildSteps(target, [-2, -1.5, -1, -0.5, 0, 0.5, 1], 1, 14),
    };
  }

  // 3. Distance / cardio habits ("Run 5 km", "Walk 3 km", "Cycle 15 km")
  const distMatch = text.match(/(\d+(?:\.\d+)?)\s*(km|kms|kilometers?|mi|miles?|m)\b/);
  if (/\b(run|running|jog|jogging|walk|walking|cycle|cycling|bike|biking|swim|swimming|hike|hiking|cardio)\b/.test(text) || distMatch) {
    const rawUnit = distMatch?.[2] ?? '';
    const isMeters = rawUnit === 'm' && !/\bmin\b/.test(text);
    const isMiles = rawUnit.startsWith('mi');
    const distVal = parseNumber(distMatch?.[1]);
    const minsMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:min|mins|minutes?)\b/);
    const minsVal = parseNumber(minsMatch?.[1]);

    if (distVal !== null && !isMeters) {
      const unit = isMiles ? 'mi' : 'km';
      return {
        kind: 'distance',
        targetValue: distVal,
        unit,
        label: 'Session proof',
        prompt: `How far did you actually go?`,
        askDuration: true,
        quickSteps: buildSteps(distVal, [-2, -1, -0.5, 0, 0.5, 1, 2], 0.5, 100),
      };
    }
    if (minsVal !== null) {
      return {
        kind: 'duration',
        targetValue: minsVal,
        unit: 'min',
        label: 'Session proof',
        prompt: `How many minutes did you do?`,
        quickSteps: buildSteps(minsVal, [-15, -10, -5, 0, 10, 15], 5, 300),
      };
    }
    if (/\b(run|running|jog|jogging|cycle|cycling|bike|biking|hike|hiking)\b/.test(text)) {
      return {
        kind: 'distance',
        targetValue: null,
        unit: 'km',
        label: 'Session proof',
        prompt: 'Log your distance or time',
        askDuration: true,
        quickSteps: [1, 2, 3, 5, 7, 10],
      };
    }
    return {
      kind: 'duration',
      targetValue: 20,
      unit: 'min',
      label: 'Session proof',
      prompt: 'How many minutes did you move?',
      quickSteps: [10, 15, 20, 30, 45, 60],
    };
  }

  // 4. Hydration habits ("Drink 2L water", "Drink 8 glasses", "2500 ml water")
  if (/\b(water|hydrat\w*|paani)\b/.test(text)) {
    const mlMatch = text.match(/(\d+(?:\.\d+)?)\s*ml\b/);
    const lMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:l|liters?|litres?)\b/);
    const glassMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:glass|glasses|cups?)\b/);
    if (glassMatch) {
      const target = parseNumber(glassMatch[1]) ?? 8;
      return {
        kind: 'hydration',
        targetValue: target,
        unit: 'glasses',
        label: 'Hydration check',
        prompt: 'How many glasses today?',
        quickSteps: buildSteps(target, [-3, -2, -1, 0, 1, 2], 1, 20),
      };
    }
    if (lMatch) {
      const target = parseNumber(lMatch[1]) ?? 2;
      return {
        kind: 'hydration',
        targetValue: target,
        unit: 'L',
        label: 'Hydration check',
        prompt: 'How many liters today?',
        quickSteps: buildSteps(target, [-1, -0.5, 0, 0.5, 1], 0.2, 8),
      };
    }
    const target = parseNumber(mlMatch?.[1]) ?? 2000;
    return {
      kind: 'hydration',
      targetValue: target,
      unit: 'ml',
      label: 'Hydration check',
      prompt: 'How much water today?',
      quickSteps: buildSteps(target, [-750, -500, -250, 0, 250, 500], 100, 6000),
    };
  }

  // 5. Duration habits ("Meditate 15 min", "Study 60 minutes", "Workout 45 min", "Stretch 10m")
  const durationMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:min|mins|minutes?|m)\b/);
  const hourMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\b/);
  if (durationMatch) {
    const target = parseNumber(durationMatch[1])!;
    return {
      kind: 'duration',
      targetValue: target,
      unit: 'min',
      label: 'Time check',
      prompt: 'How many minutes did you actually do?',
      quickSteps: buildSteps(target, [-10, -5, 0, 5, 10, 15], 1, 360),
    };
  }
  if (hourMatch) {
    const target = parseNumber(hourMatch[1])!;
    return {
      kind: 'duration',
      targetValue: target,
      unit: 'h',
      label: 'Time check',
      prompt: 'How many hours did you actually put in?',
      quickSteps: buildSteps(target, [-1, -0.5, 0, 0.5, 1], 0.2, 16),
    };
  }

  // 6. Quantity habits ("30 push-ups", "500 words", "10000 steps", "20 squats")
  const qtyMatch = text.match(/(\d+(?:\.\d+)?)\s*(push[- ]?ups?|pull[- ]?ups?|squats?|reps?|words?|steps?|notes?|problems?|questions?|sets?|lines?)\b/);
  if (qtyMatch) {
    const target = parseNumber(qtyMatch[1])!;
    const unit = qtyMatch[2]!;
    const delta = target >= 1000 ? 1000 : target >= 100 ? 50 : target >= 20 ? 5 : 1;
    return {
      kind: 'quantity',
      targetValue: target,
      unit,
      label: 'Count check',
      prompt: `How many ${unit} did you actually finish?`,
      quickSteps: buildSteps(target, [-delta * 2, -delta, 0, delta], 1, 100000),
    };
  }

  return {
    kind: 'simple',
    targetValue: null,
    unit: null,
    label: 'Check in',
    prompt: 'Quick check-in',
  };
}

/**
 * Formats a concise, honest subtitle for a completed occurrence on Today.
 */
export function formatHabitProofSummary(proof: HabitProof | null | undefined): string | null {
  if (!proof) return null;
  if (proof.kind === 'book_reading') {
    const parts: string[] = [];
    if (proof.bookTitle) parts.push(proof.bookTitle);
    if (proof.value && proof.unit) {
      parts.push(`+${proof.value} ${proof.unit === 'pages' ? 'p' : proof.unit}`);
    }
    if (proof.currentPage && proof.unit === 'pages') {
      parts.push(`p. ${proof.currentPage}`);
    }
    if (parts.length > 0) return parts.join(' · ');
  }
  if (proof.value !== null && proof.value !== undefined && proof.unit) {
    const base = `${proof.value} ${proof.unit}`;
    const withTarget = proof.targetValue && proof.value !== proof.targetValue
      ? `${base} / ${proof.targetValue} ${proof.unit}`
      : base;
    if (proof.durationMinutes) return `${withTarget} · ${proof.durationMinutes} min`;
    return withTarget;
  }
  if (proof.durationMinutes) return `${proof.durationMinutes} min`;
  if (proof.note?.trim()) return proof.note.trim().slice(0, 48);
  return null;
}

/**
 * Formats running/walking/cycling pace as `m:ss /unit` when both distance and time exist.
 */
export function formatCardioPace(distance: number | undefined, durationMinutes: number | undefined, unit = 'km'): string | null {
  if (!distance || !durationMinutes || distance <= 0 || durationMinutes <= 0) return null;
  const totalSeconds = Math.round((durationMinutes * 60) / distance);
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0 || totalSeconds > 3600) return null;
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')} /${unit}`;
}
