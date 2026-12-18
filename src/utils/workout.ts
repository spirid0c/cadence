import type { Workout, WorkoutExercise, WorkoutSet } from '../types';
import { addDays, formatShortDate, getWeekStartMonday, toDateKey } from './date';
import { generateId } from './id';

export const KNOWN_EXERCISES_DEFAULT = [
  'Dips lestés (buste penché)',
  'Tractions pronation lestées',
  'Pompes',
  'Rowing barre (barre 20 kg)',
  'Barre au front derrière la tête (barre EZ/droite)',
  'Curl en supination (barre EZ ou haltères incliné)',
  'Extensions triceps poulie haute (corde ou barre)',
  'Curls marteau (haltères)',
  'Élévations latérales',
  'Presse à cuisses inclinée (45°) / Hack Squat',
  'Leg Curl assis',
  'Leg Extension',
  'Adducteurs machine',
  'Extensions mollets presse/machine',
  'Abdos (relevés de jambes suspendu)',
];

export type ProgressionMetric = 'max_weight' | 'epley_1rm' | 'volume';

export interface LastPerformanceResult {
  summary: string;
  suggestedWeight: number | null;
}

export function epley1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0) return 0;
  if (reps <= 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

function getCompletedSets(sets: WorkoutSet[]): WorkoutSet[] {
  return sets.filter((s) => s.completed && (s.reps !== null || s.weight_kg !== null));
}

function getCompletedSetsWithReps(sets: WorkoutSet[]): WorkoutSet[] {
  return sets.filter((s) => s.completed && s.reps !== null && s.reps > 0);
}

function getSortedFinished(workouts: Workout[], excludeWorkoutId?: string): Workout[] {
  return [...workouts]
    .filter((w) => w.id !== excludeWorkoutId && Boolean(w.finished_at))
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.started_at.localeCompare(a.started_at);
    });
}

function findLatestMatchingSets(
  exerciseName: string,
  workouts: Workout[],
  excludeWorkoutId?: string
): WorkoutSet[] {
  const target = exerciseName.trim().toLowerCase();
  if (!target) return [];

  const sorted = getSortedFinished(workouts, excludeWorkoutId);
  let fallback: WorkoutSet[] = [];

  for (const wk of sorted) {
    const match = wk.exercises.find((ex) => ex.name.trim().toLowerCase() === target);
    if (!match) continue;
    const withReps = getCompletedSetsWithReps(match.sets);
    if (withReps.length > 0) {
      return withReps;
    }
    if (fallback.length === 0) {
      const anyValid = getCompletedSets(match.sets);
      if (anyValid.length > 0) fallback = anyValid;
    }
  }

  return fallback;
}

export function getLastPerformance(
  exerciseName: string,
  workouts: Workout[],
  excludeWorkoutId?: string
): LastPerformanceResult | null {
  const validSets = findLatestMatchingSets(exerciseName, workouts, excludeWorkoutId);
  if (validSets.length === 0) return null;

  const weights = validSets.map((s) => s.weight_kg);
  const hasWeights = weights.some((w) => w !== null && w > 0);
  const nonNullWeights = weights.filter((w): w is number => w !== null && w > 0);
  const allSameWeight =
    hasWeights &&
    nonNullWeights.length === validSets.length &&
    nonNullWeights.every((w) => w === nonNullWeights[0]);

  if (!hasWeights) {
    const repsList = validSets.map((s) => s.reps ?? 0).join(', ');
    return {
      summary: `Dernière fois : Poids du corps × ${repsList}`,
      suggestedWeight: 0,
    };
  }

  if (allSameWeight) {
    const w = nonNullWeights[0];
    const repsList = validSets.map((s) => s.reps ?? 0).join(', ');
    return {
      summary: `Dernière fois : ${w} kg × ${repsList}`,
      suggestedWeight: w,
    };
  }

  const pairs = validSets
    .map((s) => `${s.weight_kg ?? 0}×${s.reps ?? 0}`)
    .join(', ');
  const maxWeight = Math.max(...nonNullWeights);
  return {
    summary: `Dernière fois : ${pairs}`,
    suggestedWeight: Number.isFinite(maxWeight) ? maxWeight : null,
  };
}

export function getLastExerciseSets(
  exerciseName: string,
  workouts: Workout[],
  excludeWorkoutId?: string
): Array<{ weight_kg: number | null; reps: number | null }> {
  const validSets = findLatestMatchingSets(exerciseName, workouts, excludeWorkoutId);
  return validSets.map((s) => ({
    weight_kg: s.weight_kg,
    reps: s.reps,
  }));
}

export function buildPreFilledSets(
  exerciseName: string,
  defaultCount: number,
  workouts: Workout[],
  excludeWorkoutId?: string
): WorkoutSet[] {
  const lastSets = getLastExerciseSets(exerciseName, workouts, excludeWorkoutId);
  const lastPerf = getLastPerformance(exerciseName, workouts, excludeWorkoutId);
  const count = Math.max(1, defaultCount);

  return Array.from({ length: count }, (_, idx) => {
    const ref = lastSets[idx] ?? lastSets[lastSets.length - 1];
    return {
      id: generateId(),
      weight_kg: ref?.weight_kg ?? lastPerf?.suggestedWeight ?? null,
      reps: ref?.reps ?? null,
      completed: false,
    };
  });
}

export function resolveSetValues(
  set: WorkoutSet,
  setIndex: number,
  currentExerciseSets: WorkoutSet[],
  lastSets: Array<{ weight_kg: number | null; reps: number | null }>
): WorkoutSet {
  const ref = lastSets[setIndex] ?? lastSets[lastSets.length - 1];
  const prevSet =
    setIndex > 0
      ? [...currentExerciseSets.slice(0, setIndex)]
          .reverse()
          .find((s) => s.weight_kg !== null || s.reps !== null)
      : undefined;

  const resolvedWeight =
    set.weight_kg !== null && set.weight_kg !== undefined
      ? set.weight_kg
      : (ref?.weight_kg ?? prevSet?.weight_kg ?? null);

  const resolvedReps =
    set.reps !== null && set.reps !== undefined
      ? set.reps
      : (ref?.reps ?? prevSet?.reps ?? null);

  return {
    ...set,
    weight_kg: resolvedWeight,
    reps: resolvedReps,
  };
}

export function finalizeWorkoutExercises(
  exercises: WorkoutExercise[],
  allWorkouts: Workout[],
  excludeWorkoutId?: string
): WorkoutExercise[] {
  return exercises.map((ex) => {
    const lastSets = getLastExerciseSets(ex.name, allWorkouts, excludeWorkoutId);
    return {
      ...ex,
      sets: ex.sets.map((s, idx) =>
        s.completed ? resolveSetValues(s, idx, ex.sets, lastSets) : s
      ),
    };
  });
}

export interface ExerciseBestRecord {
  bestWeight: number;
  best1RM: number;
  hasHistory: boolean;
}

export function getExerciseBestRecords(
  exerciseName: string,
  workouts: Workout[],
  excludeWorkoutId?: string
): ExerciseBestRecord {
  const target = exerciseName.trim().toLowerCase();
  let bestWeight = 0;
  let best1RM = 0;
  let hasHistory = false;

  if (!target) return { bestWeight, best1RM, hasHistory };

  for (const wk of workouts) {
    if (wk.id === excludeWorkoutId || !wk.finished_at) continue;
    const match = wk.exercises.find((ex) => ex.name.trim().toLowerCase() === target);
    if (!match) continue;
    for (const s of getCompletedSets(match.sets)) {
      hasHistory = true;
      const w = s.weight_kg ?? 0;
      const r = s.reps ?? 0;
      if (w > bestWeight) bestWeight = w;
      const est = epley1RM(w, r);
      if (est > best1RM) best1RM = est;
    }
  }

  return { bestWeight, best1RM, hasHistory };
}

export function isSetPR(set: WorkoutSet, record: ExerciseBestRecord): boolean {
  if (!set.completed || !record.hasHistory) return false;
  const w = set.weight_kg ?? 0;
  const r = set.reps ?? 0;
  if (w <= 0 || r <= 0) return false;
  const est = epley1RM(w, r);
  return w > record.bestWeight || est > record.best1RM + 0.05;
}

export interface TopPersonalRecord {
  name: string;
  weight_kg: number;
  reps: number;
  date: string;
  est1RM: number;
}

export function getTopPersonalRecords(
  workouts: Workout[],
  limit = 6
): TopPersonalRecord[] {
  const bestByExercise = new Map<string, TopPersonalRecord>();

  for (const wk of workouts) {
    if (!wk.finished_at) continue;
    for (const ex of wk.exercises) {
      const name = ex.name.trim();
      if (!name) continue;
      for (const s of getCompletedSets(ex.sets)) {
        const w = s.weight_kg ?? 0;
        const r = s.reps ?? 0;
        if (w <= 0) continue;
        const est = Math.round(epley1RM(w, r) * 10) / 10;
        const current = bestByExercise.get(name);
        if (
          !current ||
          w > current.weight_kg ||
          (w === current.weight_kg && est > current.est1RM)
        ) {
          bestByExercise.set(name, {
            name,
            weight_kg: w,
            reps: r,
            date: wk.date,
            est1RM: est,
          });
        }
      }
    }
  }

  return Array.from(bestByExercise.values())
    .sort((a, b) => b.weight_kg - a.weight_kg || b.est1RM - a.est1RM)
    .slice(0, limit);
}

export interface WorkoutPRItem {
  exerciseName: string;
  weight_kg: number;
  reps: number;
}

export function computeWorkoutPRs(
  workout: Workout,
  allWorkouts: Workout[]
): WorkoutPRItem[] {
  const prs: WorkoutPRItem[] = [];
  for (const ex of workout.exercises) {
    const record = getExerciseBestRecords(ex.name, allWorkouts, workout.id);
    if (!record.hasHistory) continue;
    let bestSetForEx: WorkoutSet | null = null;
    for (const s of ex.sets) {
      if (isSetPR(s, record)) {
        if (
          !bestSetForEx ||
          epley1RM(s.weight_kg ?? 0, s.reps ?? 0) >
            epley1RM(bestSetForEx.weight_kg ?? 0, bestSetForEx.reps ?? 0)
        ) {
          bestSetForEx = s;
        }
      }
    }
    if (bestSetForEx) {
      prs.push({
        exerciseName: ex.name,
        weight_kg: bestSetForEx.weight_kg ?? 0,
        reps: bestSetForEx.reps ?? 0,
      });
    }
  }
  return prs;
}

export function computeWorkoutTotalVolume(workout: Workout): number {
  let volume = 0;
  for (const ex of workout.exercises) {
    for (const s of ex.sets) {
      if (s.completed && s.weight_kg && s.reps) {
        volume += s.weight_kg * s.reps;
      }
    }
  }
  return Math.round(volume);
}

export function getUniqueExerciseNames(workouts: Workout[]): string[] {
  const counts = new Map<string, number>();
  for (const wk of workouts) {
    if (!wk.finished_at) continue;
    for (const ex of wk.exercises) {
      const name = ex.name.trim();
      if (!name) continue;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }

  if (counts.size === 0) {
    return [...KNOWN_EXERCISES_DEFAULT];
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
    .map(([name]) => name);
}

export interface ExerciseHistoryPoint {
  date: string;
  label: string;
  value: number;
}

export function getExerciseHistory(
  exerciseName: string,
  workouts: Workout[],
  metric: ProgressionMetric
): ExerciseHistoryPoint[] {
  const target = exerciseName.trim().toLowerCase();
  if (!target) return [];

  const finished = [...workouts]
    .filter((w) => Boolean(w.finished_at))
    .sort((a, b) => a.date.localeCompare(b.date) || a.started_at.localeCompare(b.started_at));

  const points: ExerciseHistoryPoint[] = [];

  for (const wk of finished) {
    const match = wk.exercises.find((ex) => ex.name.trim().toLowerCase() === target);
    if (!match) continue;
    const validSets = getCompletedSets(match.sets);
    if (validSets.length === 0) continue;

    let value = 0;
    if (metric === 'max_weight') {
      value = Math.max(...validSets.map((s) => s.weight_kg ?? 0));
    } else if (metric === 'epley_1rm') {
      value = Math.max(
        ...validSets.map((s) => epley1RM(s.weight_kg ?? 0, s.reps ?? 0))
      );
    } else {
      value = validSets.reduce(
        (acc, s) => acc + (s.weight_kg ?? 0) * (s.reps ?? 0),
        0
      );
    }

    points.push({
      date: wk.date,
      label: formatShortDate(wk.date),
      value: Math.round(value * 10) / 10,
    });
  }

  return points;
}

export function countWorkoutsLastNDays(workouts: Workout[], days: number): number {
  const today = toDateKey();
  const minDate = addDays(today, -(days - 1));
  return workouts.filter((w) => Boolean(w.finished_at) && w.date >= minDate && w.date <= today)
    .length;
}

export function getWeeklyWorkoutStreak(workouts: Workout[]): number {
  const activeWeeks = new Set<string>();
  for (const wk of workouts) {
    if (!wk.finished_at) continue;
    activeWeeks.add(getWeekStartMonday(wk.date));
  }
  if (activeWeeks.size === 0) return 0;

  let cursor = getWeekStartMonday(toDateKey());
  if (!activeWeeks.has(cursor)) {
    cursor = addDays(cursor, -7);
    if (!activeWeeks.has(cursor)) {
      return 0;
    }
  }

  let streak = 0;
  while (activeWeeks.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -7);
  }
  return streak;
}
