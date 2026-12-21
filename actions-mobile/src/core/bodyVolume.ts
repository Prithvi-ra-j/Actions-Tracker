export type VolumeSetRow = { reps: number; weight: number; completed?: boolean };
export type VolumeExerciseInput = {
  name: string;
  kind: 'strength' | 'bodyweight' | 'cardio';
  sets: number;
  reps: number;
  weight: number;
  durationMinutes?: number;
  distanceKm?: number;
  holdSeconds?: number;
  setRows?: VolumeSetRow[];
};

/**
 * Computes total volume (sum of reps × weight) for strength exercises.
 * Uses per-set rows when present; falls back to sets × reps × weight only if setRows is empty.
 */
export function computeExerciseVolume(exercise: VolumeExerciseInput): number {
  if (exercise.kind !== 'strength') return 0;
  const rows = exercise.setRows ?? [];
  if (rows.length > 0) {
    return Math.round(rows.reduce((sum, row) => {
      const reps = Number.isFinite(row.reps) && row.reps > 0 ? row.reps : 0;
      const weight = Number.isFinite(row.weight) && row.weight > 0 ? row.weight : 0;
      return sum + reps * weight;
    }, 0));
  }
  const sets = Math.max(0, Number.isFinite(exercise.sets) ? exercise.sets : 0);
  const reps = Math.max(0, Number.isFinite(exercise.reps) ? exercise.reps : 0);
  const weight = Math.max(0, Number.isFinite(exercise.weight) ? exercise.weight : 0);
  return Math.round(sets * reps * weight);
}

export function computeSessionVolume(exercises: VolumeExerciseInput[]): number {
  return Math.round(exercises.reduce((sum, ex) => sum + computeExerciseVolume(ex), 0));
}

/**
 * Formats an honest compact summary for a workout row so mixed per-set weights
 * never masquerade as uniform `3×10 · 10 kg`.
 */
export function formatCompactExerciseSummary(exercise: VolumeExerciseInput): string {
  if (exercise.kind === 'cardio') {
    const parts = [
      exercise.durationMinutes ? `${exercise.durationMinutes} min` : '',
      exercise.distanceKm ? `${exercise.distanceKm} km` : '',
    ].filter(Boolean);
    return parts.join(' · ') || 'Cardio';
  }
  if (exercise.kind === 'bodyweight') {
    if (exercise.holdSeconds) return `${exercise.sets}×${exercise.holdSeconds}s hold`;
    const reps = exercise.reps || exercise.setRows?.find(r => r.reps > 0)?.reps || 0;
    return `${exercise.sets}×${reps > 0 ? `${reps} reps` : 'set'}`;
  }
  const rows = exercise.setRows ?? [];
  if (rows.length === 0) {
    return `${exercise.sets}×${exercise.reps}${exercise.weight > 0 ? ` · ${exercise.weight} kg` : ''}`;
  }
  const weights = rows.map(r => (Number.isFinite(r.weight) && r.weight > 0 ? r.weight : 0));
  const repsList = rows.map(r => (Number.isFinite(r.reps) && r.reps > 0 ? r.reps : 0));
  const allSameWeight = weights.every(w => w === weights[0]);
  const allSameReps = repsList.every(r => r === repsList[0]);

  if (allSameWeight && allSameReps) {
    const w = weights[0]!;
    return `${rows.length}×${repsList[0]!}${w > 0 ? ` · ${w} kg` : ''}`;
  }
  const minW = Math.min(...weights);
  const maxW = Math.max(...weights);
  const totalReps = repsList.reduce((sum, r) => sum + r, 0);
  if (maxW === 0) return `${rows.length} sets · ${totalReps} reps`;
  if (minW === maxW) return `${rows.length} sets · ${totalReps} reps @ ${maxW} kg`;
  return `${rows.length} sets · ${minW}–${maxW} kg`;
}
