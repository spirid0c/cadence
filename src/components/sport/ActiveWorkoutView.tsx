import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Info,
  Plus,
  Timer,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { RestTimerControls } from '../../hooks/useRestTimer';
import type { RestPrefs } from '../../services/config';
import type { Workout, WorkoutExercise, WorkoutSet } from '../../types';
import { formatDuration } from '../../utils/date';
import { generateId } from '../../utils/id';
import {
  buildPreFilledSets,
  finalizeWorkoutExercises,
  getExerciseBestRecords,
  getLastExerciseSets,
  getLastPerformance,
  isSetPR,
  KNOWN_EXERCISES_DEFAULT,
  resolveSetValues,
} from '../../utils/workout';
import { IOSActionSheet } from '../ios/IOSActionSheet';
import { IOSSegmentedControl } from '../ios/IOSSegmentedControl';
import { IOSSwitch } from '../ios/IOSSwitch';
import { ModalSheet } from '../layout/ModalSheet';

interface ActiveWorkoutViewProps {
  workout: Workout;
  allWorkouts: Workout[];
  restTimer: RestTimerControls;
  restPrefs: RestPrefs;
  onUpdateRestPrefs: (next: RestPrefs) => void;
  onChangeWorkout: (next: Workout) => Promise<void>;
  onFinishWorkout: (workout: Workout) => Promise<void>;
  onCancelWorkout: (id: string) => Promise<void>;
  onNotify?: (msg: string) => void;
}

type RestPresetId = '90' | '120' | '180';

interface SetRowProps {
  index: number;
  set: WorkoutSet;
  isFocused: boolean;
  isPR: boolean;
  lastSet?: { weight_kg: number | null; reps: number | null };
  prevSet?: WorkoutSet;
  onFocus: () => void;
  onUpdate: (patch: Partial<WorkoutSet>) => void;
  onToggleComplete: () => void;
  onDelete: () => void;
}

function SetRow({
  index,
  set,
  isFocused,
  isPR,
  lastSet,
  prevSet,
  onFocus,
  onUpdate,
  onToggleComplete,
  onDelete,
}: SetRowProps) {
  const [weightDraft, setWeightDraft] = useState(
    set.weight_kg !== null && set.weight_kg !== undefined ? String(set.weight_kg) : ''
  );
  const [repsDraft, setRepsDraft] = useState(
    set.reps !== null && set.reps !== undefined ? String(set.reps) : ''
  );

  useEffect(() => {
    const external =
      set.weight_kg !== null && set.weight_kg !== undefined ? String(set.weight_kg) : '';
    const trimmed = weightDraft.trim();
    if (trimmed === '' && external !== '') {
      setWeightDraft(external);
      return;
    }
    const parsedDraft = Number(trimmed.replace(',', '.'));
    if (
      set.weight_kg !== null &&
      set.weight_kg !== undefined &&
      (!Number.isFinite(parsedDraft) || parsedDraft !== set.weight_kg) &&
      !trimmed.endsWith('.') &&
      !trimmed.endsWith(',')
    ) {
      setWeightDraft(external);
    }
  }, [set.weight_kg]);

  useEffect(() => {
    const external =
      set.reps !== null && set.reps !== undefined ? String(set.reps) : '';
    const trimmed = repsDraft.trim();
    if (trimmed === '' && external !== '') {
      setRepsDraft(external);
      return;
    }
    const parsedDraft = parseInt(trimmed, 10);
    if (
      set.reps !== null &&
      set.reps !== undefined &&
      (!Number.isFinite(parsedDraft) || parsedDraft !== set.reps)
    ) {
      setRepsDraft(external);
    }
  }, [set.reps]);

  const handleWeightChange = (raw: string) => {
    const normalized = raw.replace(',', '.');
    setWeightDraft(raw);
    if (normalized.trim() === '') {
      onUpdate({ weight_kg: null });
      return;
    }
    const num = Number(normalized);
    if (Number.isFinite(num) && num >= 0) {
      onUpdate({ weight_kg: num });
    }
  };

  const handleRepsChange = (raw: string) => {
    setRepsDraft(raw);
    if (raw.trim() === '') {
      onUpdate({ reps: null });
      return;
    }
    const num = parseInt(raw, 10);
    if (Number.isFinite(num) && num >= 0) {
      onUpdate({ reps: num });
    }
  };

  const bumpWeight = (delta: number) => {
    const base = set.weight_kg ?? lastSet?.weight_kg ?? 0;
    const next = Math.max(0, Math.round((base + delta) * 10) / 10);
    setWeightDraft(String(next));
    onUpdate({ weight_kg: next });
  };

  const bumpReps = (delta: number) => {
    const base = set.reps ?? lastSet?.reps ?? 0;
    const next = Math.max(0, base + delta);
    setRepsDraft(String(next));
    onUpdate({ reps: next });
  };

  const copySource = prevSet ?? lastSet;
  const handleCopyPrevious = () => {
    if (!copySource) return;
    const nextW = copySource.weight_kg ?? set.weight_kg;
    const nextR = copySource.reps ?? set.reps;
    if (nextW !== null && nextW !== undefined) setWeightDraft(String(nextW));
    if (nextR !== null && nextR !== undefined) setRepsDraft(String(nextR));
    onUpdate({ weight_kg: nextW ?? null, reps: nextR ?? null });
  };

  return (
    <div className="space-y-1.5">
      <div
        className={`grid grid-cols-[28px_1fr_1fr_44px_32px] items-center gap-1.5 rounded-xl p-1 transition ${
          set.completed
            ? 'bg-success/15'
            : isFocused
              ? 'bg-accent/10'
              : 'bg-bg-light/70 dark:bg-fill-dark/45'
        }`}
      >
        <div className="flex flex-col items-center justify-center">
          <span className="font-rounded text-[13px] font-bold text-[#8E8E93] tabular-nums">
            {index + 1}
          </span>
          {isPR && (
            <span
              title="Record personnel !"
              className="mt-0.5 inline-flex items-center rounded bg-[#FF9F0A]/20 px-1 py-0.5 text-[9px] font-bold text-[#FF9F0A]"
            >
              <Trophy className="h-2.5 w-2.5" />
            </span>
          )}
        </div>

        <input
          type="text"
          inputMode="decimal"
          onFocus={onFocus}
          value={weightDraft}
          onChange={(e) => handleWeightChange(e.target.value)}
          placeholder={
            lastSet?.weight_kg !== null && lastSet?.weight_kg !== undefined
              ? String(lastSet.weight_kg)
              : 'kg'
          }
          aria-label={`Charge série ${index + 1}`}
          className="font-rounded min-h-[44px] w-full rounded-[10px] bg-white px-2 text-center text-[15px] font-semibold tabular-nums outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
        />

        <input
          type="text"
          inputMode="numeric"
          onFocus={onFocus}
          value={repsDraft}
          onChange={(e) => handleRepsChange(e.target.value)}
          placeholder={
            lastSet?.reps !== null && lastSet?.reps !== undefined
              ? String(lastSet.reps)
              : 'reps'
          }
          aria-label={`Répétitions série ${index + 1}`}
          className="font-rounded min-h-[44px] w-full rounded-[10px] bg-white px-2 text-center text-[15px] font-semibold tabular-nums outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
        />

        <button
          type="button"
          onClick={onToggleComplete}
          aria-label={set.completed ? 'Annuler validation série' : 'Valider la série'}
          className={`flex h-10 w-10 mx-auto items-center justify-center rounded-full border-[1.8px] transition active:scale-90 ${
            set.completed
              ? 'animate-check-pop border-success bg-success text-black'
              : 'border-[#C7C7CC] bg-transparent text-[#8E8E93] dark:border-[#48484A]'
          }`}
        >
          <Check className="h-4 w-4" strokeWidth={3} />
        </button>

        <button
          type="button"
          onClick={onDelete}
          aria-label="Supprimer la série"
          className="flex h-11 w-8 items-center justify-center rounded-xl text-[#8E8E93] transition hover:text-[#FF453A] active:scale-90"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* One-handed quick stepper bar when row is focused */}
      {isFocused && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="animate-fade-in flex items-center gap-1 overflow-x-auto no-scrollbar px-1 pb-1"
        >
          <button
            type="button"
            onClick={() => bumpWeight(-2.5)}
            className="min-h-[36px] shrink-0 rounded-full bg-fill-light px-3 text-[12px] font-semibold tabular-nums active:opacity-60 dark:bg-fill-dark"
          >
            -2.5 kg
          </button>
          <button
            type="button"
            onClick={() => bumpWeight(2.5)}
            className="min-h-[36px] shrink-0 rounded-full bg-accent/15 px-3 text-[12px] font-semibold text-accent tabular-nums active:opacity-60"
          >
            +2.5 kg
          </button>
          <button
            type="button"
            onClick={() => bumpReps(-1)}
            className="min-h-[36px] shrink-0 rounded-full bg-fill-light px-3 text-[12px] font-semibold tabular-nums active:opacity-60 dark:bg-fill-dark"
          >
            -1 rep
          </button>
          <button
            type="button"
            onClick={() => bumpReps(1)}
            className="min-h-[36px] shrink-0 rounded-full bg-accent/15 px-3 text-[12px] font-semibold text-accent tabular-nums active:opacity-60"
          >
            +1 rep
          </button>
          {copySource && (copySource.weight_kg !== null || copySource.reps !== null) && (
            <button
              type="button"
              onClick={handleCopyPrevious}
              className="ml-auto inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-fill-light px-3 text-[12px] font-medium text-slate-600 active:opacity-60 dark:bg-fill-dark dark:text-white/80"
            >
              <Copy className="h-3 w-3" />
              <span>Copier</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function ActiveWorkoutView({
  workout,
  allWorkouts,
  restTimer,
  restPrefs,
  onUpdateRestPrefs,
  onChangeWorkout,
  onFinishWorkout,
  onCancelWorkout,
  onNotify,
}: ActiveWorkoutViewProps) {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(
      0,
      Math.floor((Date.now() - new Date(workout.started_at).getTime()) / 1000)
    )
  );
  const [focusedSetId, setFocusedSetId] = useState<string | null>(null);
  const [openGuideIds, setOpenGuideIds] = useState<Record<string, boolean>>({});
  const [addExerciseOpen, setAddExerciseOpen] = useState(false);
  const [customExerciseName, setCustomExerciseName] = useState('');
  const [notesDraft, setNotesDraft] = useState(workout.notes ?? '');
  const [cancelSheetOpen, setCancelSheetOpen] = useState(false);

  useEffect(() => {
    setNotesDraft(workout.notes ?? '');
  }, [workout.id, workout.notes]);

  useEffect(() => {
    const startMs = new Date(workout.started_at).getTime();
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [workout.started_at]);

  const knownExercises = useMemo(() => {
    const set = new Set<string>(KNOWN_EXERCISES_DEFAULT);
    for (const wk of allWorkouts) {
      for (const ex of wk.exercises) {
        if (ex.name.trim()) set.add(ex.name.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [allWorkouts]);

  const filteredKnownExercises = useMemo(() => {
    const q = customExerciseName.trim().toLowerCase();
    if (!q) return knownExercises;
    return knownExercises.filter((name) => name.toLowerCase().includes(q));
  }, [knownExercises, customExerciseName]);

  const updateExercise = (exId: string, updater: (ex: WorkoutExercise) => WorkoutExercise) => {
    const next: Workout = {
      ...workout,
      exercises: workout.exercises.map((ex) => (ex.id === exId ? updater(ex) : ex)),
    };
    void onChangeWorkout(next);
  };

  const handleAddSet = (ex: WorkoutExercise) => {
    const lastSet = ex.sets[ex.sets.length - 1];
    const lastSets = getLastExerciseSets(ex.name, allWorkouts, workout.id);
    const refSet = lastSets[ex.sets.length] ?? lastSets[lastSets.length - 1];
    const lastPerf = getLastPerformance(ex.name, allWorkouts, workout.id);
    const newSet: WorkoutSet = {
      id: generateId(),
      weight_kg: lastSet?.weight_kg ?? refSet?.weight_kg ?? lastPerf?.suggestedWeight ?? null,
      reps: lastSet?.reps ?? refSet?.reps ?? null,
      completed: false,
    };
    updateExercise(ex.id, (curr) => ({
      ...curr,
      sets: [...curr.sets, newSet],
    }));
    setFocusedSetId(newSet.id);
  };

  const handleToggleSet = (ex: WorkoutExercise, setId: string) => {
    let becameCompleted = false;
    let hitPR = false;
    const bestRecord = getExerciseBestRecords(ex.name, allWorkouts, workout.id);
    const lastSets = getLastExerciseSets(ex.name, allWorkouts, workout.id);

    const next: Workout = {
      ...workout,
      exercises: workout.exercises.map((rowEx) => {
        if (rowEx.id !== ex.id) return rowEx;
        return {
          ...rowEx,
          sets: rowEx.sets.map((s, idx) => {
            if (s.id !== setId) return s;
            const nextDone = !s.completed;
            const resolved = nextDone ? resolveSetValues(s, idx, rowEx.sets, lastSets) : s;
            const updatedSet: WorkoutSet = {
              ...resolved,
              completed: nextDone,
              completed_at: nextDone ? new Date().toISOString() : undefined,
            };
            if (nextDone) {
              becameCompleted = true;
              if (isSetPR(updatedSet, bestRecord)) hitPR = true;
            }
            return updatedSet;
          }),
        };
      }),
    };
    void onChangeWorkout(next);
    if (hitPR) {
      onNotify?.(`Nouveau PR sur ${ex.name} !`);
    }
    if (becameCompleted && restPrefs.autoStart) {
      restTimer.start(ex.restSeconds ?? restPrefs.defaultSeconds);
    }
  };

  const handleAddExercise = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const lastSets = getLastExerciseSets(clean, allWorkouts, workout.id);
    const prefilled = buildPreFilledSets(
      clean,
      lastSets.length > 0 ? lastSets.length : 1,
      allWorkouts,
      workout.id
    );
    const newExercise: WorkoutExercise = {
      id: generateId(),
      name: clean,
      sets: prefilled,
    };
    void onChangeWorkout({
      ...workout,
      exercises: [...workout.exercises, newExercise],
    });
    setFocusedSetId(prefilled[0]?.id ?? null);
    setCustomExerciseName('');
    setAddExerciseOpen(false);
  };

  const handleRemoveExercise = (exId: string) => {
    void onChangeWorkout({
      ...workout,
      exercises: workout.exercises.filter((e) => e.id !== exId),
    });
  };

  const totalCompletedSets = workout.exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
    0
  );

  const presetValue: RestPresetId =
    restPrefs.defaultSeconds === 90
      ? '90'
      : restPrefs.defaultSeconds === 180
        ? '180'
        : '120';

  return (
    <div className="space-y-4 pb-8 pt-1">
      {/* Top workout summary & controls */}
      <div className="ios-group p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={workout.title}
              onChange={(e) =>
                void onChangeWorkout({ ...workout, title: e.target.value })
              }
              aria-label="Nom de la séance"
              className="w-full bg-transparent text-[22px] font-bold tracking-tight outline-none focus:text-accent"
            />
            <div className="mt-1 flex items-center gap-3 text-[13px] text-[#8E8E93] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-accent" />
                {formatDuration(elapsedSec)}
              </span>
              <span>
                {totalCompletedSets} série{totalCompletedSets > 1 ? 's' : ''} validée
                {totalCompletedSets > 1 ? 's' : ''}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              void onFinishWorkout({
                ...workout,
                notes: notesDraft,
                exercises: finalizeWorkoutExercises(
                  workout.exercises,
                  allWorkouts,
                  workout.id
                ),
              })
            }
            className="min-h-[38px] shrink-0 rounded-full bg-success px-4 text-[14px] font-bold text-black transition active:opacity-75"
          >
            Terminer
          </button>
        </div>

        <div className="ios-hairline my-3" />

        <div className="flex items-center justify-between gap-3">
          <span className="text-[14px] font-medium">Chrono automatique</span>
          <IOSSwitch
            checked={restPrefs.autoStart}
            onChange={(checked) =>
              onUpdateRestPrefs({ ...restPrefs, autoStart: checked })
            }
            ariaLabel="Démarrer le chrono automatiquement"
          />
        </div>

        <div className="mt-3">
          <IOSSegmentedControl<RestPresetId>
            value={presetValue}
            onChange={(val) => {
              const sec = Number(val);
              onUpdateRestPrefs({ ...restPrefs, defaultSeconds: sec });
              restTimer.start(sec);
            }}
            options={[
              { id: '90', label: '1m30' },
              { id: '120', label: '2m' },
              { id: '180', label: '3m' },
            ]}
          />
        </div>
      </div>

      {/* Workout Note Hint if present */}
      {workout.notes && workout.notes.trim().length > 0 && (
        <div className="ios-group flex items-start gap-2.5 px-3.5 py-2.5 text-[12.5px] text-[#8E8E93]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p className="leading-snug">{workout.notes}</p>
        </div>
      )}

      {/* Exercises */}
      {workout.exercises.length === 0 ? (
        <div className="ios-group p-6 text-center">
          <p className="text-[15px] font-semibold">Séance libre prête</p>
          <p className="mt-1 text-[13px] text-[#8E8E93]">
            Ajoute un exercice ci-dessous : tes dernières perfs seront pré-remplies automatiquement.
          </p>
        </div>
      ) : null}
      <div className="space-y-3">
        {workout.exercises.map((ex) => {
          const lastPerf = getLastPerformance(ex.name, allWorkouts, workout.id);
          const lastSets = getLastExerciseSets(ex.name, allWorkouts, workout.id);
          const bestRecord = getExerciseBestRecords(ex.name, allWorkouts, workout.id);
          const guideOpen = Boolean(openGuideIds[ex.id]);
          const hasGuide = Boolean(ex.instructions || ex.progressionGoal);

          return (
            <div key={ex.id} className="ios-group p-3.5">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="text-[16px] font-semibold tracking-tight leading-snug">
                    {ex.name}
                  </h3>
                  {(ex.repRange || ex.restSeconds) && (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {ex.repRange && (
                        <span className="rounded-full bg-fill-light px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-fill-dark dark:text-white/80">
                          {ex.repRange}
                        </span>
                      )}
                      {ex.restSeconds && (
                        <button
                          type="button"
                          onClick={() => restTimer.start(ex.restSeconds!)}
                          className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-semibold text-accent active:opacity-65 tabular-nums"
                        >
                          <Timer className="h-3 w-3" />
                          <span>Repos {ex.restSeconds}s</span>
                        </button>
                      )}
                    </div>
                  )}
                  <p className="mt-1 text-[12px] text-[#8E8E93] tabular-nums">
                    {lastPerf ? lastPerf.summary : 'Première séance enregistrée'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleRemoveExercise(ex.id)}
                  aria-label={`Supprimer ${ex.name}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#8E8E93] transition hover:text-[#FF453A] active:opacity-60"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {hasGuide && (
                <div className="mb-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenGuideIds((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))
                    }
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-accent active:opacity-60"
                  >
                    <Info className="h-3.5 w-3.5" />
                    <span>Consignes & objectif</span>
                    {guideOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>

                  {guideOpen && (
                    <div className="mt-1.5 space-y-1.5 rounded-xl bg-bg-light p-2.5 text-[12px] leading-relaxed dark:bg-fill-dark">
                      {ex.instructions && (
                        <p className="text-slate-700 dark:text-white/85">
                          <span className="font-semibold text-[#8E8E93]">Consigne : </span>
                          {ex.instructions}
                        </p>
                      )}
                      {ex.progressionGoal && (
                        <p className="text-success">
                          <span className="font-semibold">Objectif : </span>
                          {ex.progressionGoal}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="mb-1 grid grid-cols-[28px_1fr_1fr_44px_32px] gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                <span className="text-center">#</span>
                <span className="text-center">Charge</span>
                <span className="text-center">Reps</span>
                <span className="text-center">OK</span>
                <span />
              </div>

              <div className="space-y-1.5">
                {ex.sets.map((s, idx) => (
                  <SetRow
                    key={s.id}
                    index={idx}
                    set={s}
                    isFocused={focusedSetId === s.id}
                    isPR={isSetPR(s, bestRecord)}
                    lastSet={lastSets[idx] ?? lastSets[lastSets.length - 1]}
                    prevSet={idx > 0 ? ex.sets[idx - 1] : undefined}
                    onFocus={() => setFocusedSetId(s.id)}
                    onUpdate={(patch) =>
                      updateExercise(ex.id, (curr) => ({
                        ...curr,
                        sets: curr.sets.map((row) =>
                          row.id === s.id ? { ...row, ...patch } : row
                        ),
                      }))
                    }
                    onToggleComplete={() => handleToggleSet(ex, s.id)}
                    onDelete={() =>
                      updateExercise(ex.id, (curr) => ({
                        ...curr,
                        sets: curr.sets.filter((row) => row.id !== s.id),
                      }))
                    }
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => handleAddSet(ex)}
                className="mt-2.5 flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-fill-light/70 text-[13.5px] font-semibold text-accent transition active:opacity-60 dark:bg-fill-dark"
              >
                <Plus className="h-4 w-4" />
                <span>Ajouter une série</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Add exercise CTA */}
      <button
        type="button"
        onClick={() => setAddExerciseOpen(true)}
        className="ios-group flex min-h-[48px] w-full items-center justify-center gap-2 text-[15px] font-semibold text-accent transition active:opacity-60"
      >
        <Plus className="h-4 w-4" />
        <span>Ajouter un exercice</span>
      </button>

      {/* Free Notes */}
      <div className="ios-group p-3.5">
        <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
          Notes de séance
        </label>
        <textarea
          rows={3}
          value={notesDraft}
          onChange={(e) => {
            const v = e.target.value;
            setNotesDraft(v);
            void onChangeWorkout({ ...workout, notes: v });
          }}
          placeholder="Ressenti, fatigue, réglages machine…"
          className="w-full rounded-xl bg-bg-light p-3 text-[15px] outline-none placeholder:text-[#8E8E93] focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
        />
      </div>

      {/* Cancel / Delete workout via detached iOS Action Sheet */}
      <button
        type="button"
        onClick={() => setCancelSheetOpen(true)}
        className="min-h-[44px] w-full text-center text-[15px] font-medium text-[#FF3B30] transition active:opacity-60 dark:text-[#FF453A]"
      >
        Abandonner la séance
      </button>

      <IOSActionSheet
        open={cancelSheetOpen}
        title="Abandonner cette séance ?"
        message="Les séries enregistrées pour cette séance seront supprimées."
        destructiveLabel="Supprimer la séance"
        onConfirm={() => {
          setCancelSheetOpen(false);
          void onCancelWorkout(workout.id);
        }}
        onCancel={() => setCancelSheetOpen(false)}
      />

      {/* Add Exercise Modal */}
      <ModalSheet
        open={addExerciseOpen}
        onClose={() => setAddExerciseOpen(false)}
        title="Ajouter un exercice"
        subtitle="Sélectionne un exercice ou saisis un nom"
        bgMode="grouped"
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={customExerciseName}
              onChange={(e) => setCustomExerciseName(e.target.value)}
              placeholder="Nom personnalisé…"
              className="min-h-[44px] flex-1 rounded-xl bg-white px-3.5 text-[15px] outline-none dark:bg-card-dark"
            />
            <button
              type="button"
              disabled={!customExerciseName.trim()}
              onClick={() => handleAddExercise(customExerciseName)}
              className="min-h-[44px] rounded-xl bg-accent px-4 text-[14px] font-semibold text-accent-fg disabled:opacity-40"
            >
              Ajouter
            </button>
          </div>

          <div className="space-y-1.5">
            <p className="px-2 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              {customExerciseName.trim() ? 'Suggestions' : 'Exercices fréquents'}
            </p>
            <div className="ios-group">
              {filteredKnownExercises.length === 0 ? (
                <p className="px-4 py-3 text-[13px] text-[#8E8E93]">
                  Aucun exercice existant trouvé — clique sur « Ajouter » pour le créer.
                </p>
              ) : (
                filteredKnownExercises.map((exName, idx) => {
                  const perf = getLastPerformance(exName, allWorkouts, workout.id);
                  return (
                    <div key={exName}>
                      {idx > 0 && <div className="ios-hairline ml-4" />}
                      <button
                        type="button"
                        onClick={() => handleAddExercise(exName)}
                        className="flex min-h-[52px] w-full items-center justify-between gap-2 px-4 py-2 text-left transition active:bg-black/5 dark:active:bg-white/5"
                      >
                        <div className="min-w-0">
                          <p className="text-[15px] font-medium truncate">{exName}</p>
                          {perf && (
                            <p className="text-[11.5px] text-[#8E8E93] truncate tabular-nums">
                              {perf.summary}
                            </p>
                          )}
                        </div>
                        <Plus className="h-4 w-4 shrink-0 text-accent" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </ModalSheet>
    </div>
  );
}
