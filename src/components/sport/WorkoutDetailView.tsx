import {
  Calendar,
  Check,
  ChevronLeft,
  Clock,
  Dumbbell,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { Workout, WorkoutSet } from '../../types';
import { formatDuration, formatShortDate } from '../../utils/date';
import { generateId } from '../../utils/id';
import { computeWorkoutTotalVolume } from '../../utils/workout';
import { IOSActionSheet } from '../ios/IOSActionSheet';

interface WorkoutDetailViewProps {
  workout: Workout;
  onClose: () => void;
  onSaveEdited: (updated: Workout) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function cloneWorkout(wk: Workout): Workout {
  return {
    ...wk,
    exercises: wk.exercises.map((ex) => ({
      ...ex,
      sets: ex.sets.map((s) => ({ ...s })),
    })),
  };
}

export function WorkoutDetailView({
  workout,
  onClose,
  onSaveEdited,
  onDelete,
}: WorkoutDetailViewProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<Workout>(() => cloneWorkout(workout));
  const [saving, setSaving] = useState(false);
  const [deleteSheetOpen, setDeleteSheetOpen] = useState(false);

  const displayed = isEditing ? draft : workout;
  const totalCompletedSets = displayed.exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
    0
  );
  const totalVolume = computeWorkoutTotalVolume(displayed);

  const startEditing = () => {
    setDraft(cloneWorkout(workout));
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setDraft(cloneWorkout(workout));
    setIsEditing(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Preserve strictly original id, date, started_at, finished_at, and duration_sec
      const preserved: Workout = {
        ...draft,
        id: workout.id,
        date: workout.date,
        started_at: workout.started_at,
        finished_at: workout.finished_at,
        duration_sec: workout.duration_sec,
        updated_at: new Date().toISOString(),
      };
      await onSaveEdited(preserved);
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const updateSet = (exId: string, setId: string, patch: Partial<WorkoutSet>) => {
    setDraft((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) =>
        ex.id !== exId
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
            }
      ),
    }));
  };

  const addSet = (exId: string) => {
    setDraft((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) => {
        if (ex.id !== exId) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              id: generateId(),
              weight_kg: last?.weight_kg ?? null,
              reps: last?.reps ?? null,
              completed: true,
              completed_at: workout.finished_at ?? workout.started_at,
            },
          ],
        };
      }),
    }));
  };

  const removeSet = (exId: string, setId: string) => {
    setDraft((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) =>
        ex.id !== exId
          ? ex
          : { ...ex, sets: ex.sets.filter((s) => s.id !== setId) }
      ),
    }));
  };

  return (
    <div className="space-y-4 pb-8 pt-1">
      {/* Navigation bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={isEditing ? cancelEditing : onClose}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-full pr-3 text-[15px] font-semibold text-accent active:opacity-60"
        >
          <ChevronLeft className="h-5 w-5 -ml-1" />
          <span>{isEditing ? 'Annuler' : 'Fermer'}</span>
        </button>

        {isEditing ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="min-h-[38px] rounded-full bg-accent px-4 text-[14px] font-semibold text-accent-fg transition active:opacity-75 disabled:opacity-40"
          >
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        ) : (
          <button
            type="button"
            onClick={startEditing}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-fill-light px-3.5 text-[13.5px] font-semibold text-accent transition active:opacity-65 dark:bg-fill-dark"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Modifier</span>
          </button>
        )}
      </div>

      {/* Summary card */}
      <div className="ios-group p-4">
        <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
          <Calendar className="h-3.5 w-3.5 text-accent" />
          <span>{formatShortDate(displayed.date)}</span>
          <span>·</span>
          <span>{isEditing ? 'Mode édition' : 'Consultation'}</span>
        </div>

        {isEditing ? (
          <input
            type="text"
            value={draft.title}
            onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
            aria-label="Nom de la séance"
            className="mt-1.5 w-full rounded-xl bg-bg-light px-3 py-2 text-[20px] font-bold tracking-tight outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
          />
        ) : (
          <h2 className="mt-1 text-[24px] font-bold tracking-tight leading-tight">
            {displayed.title}
          </h2>
        )}

        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-bg-light px-3 py-2 dark:bg-fill-dark">
            <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              Séries
            </p>
            <p className="font-rounded mt-0.5 text-[16px] font-bold tabular-nums">
              {totalCompletedSets}
            </p>
          </div>
          <div className="rounded-xl bg-bg-light px-3 py-2 dark:bg-fill-dark">
            <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              Volume
            </p>
            <p className="font-rounded mt-0.5 text-[16px] font-bold tabular-nums">
              {totalVolume > 0 ? `${totalVolume.toLocaleString('fr-FR')} kg` : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-bg-light px-3 py-2 dark:bg-fill-dark">
            <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              Durée
            </p>
            <p className="font-rounded mt-0.5 inline-flex items-center gap-1 text-[16px] font-bold tabular-nums">
              <Clock className="h-3.5 w-3.5 text-accent" />
              <span>{displayed.duration_sec ? formatDuration(displayed.duration_sec) : '—'}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Exercises list */}
      <div className="space-y-3">
        {displayed.exercises.length === 0 ? (
          <div className="ios-group p-6 text-center text-[13px] text-[#8E8E93]">
            Aucun exercice enregistré dans cette séance.
          </div>
        ) : (
          displayed.exercises.map((ex) => (
            <div key={ex.id} className="ios-group p-3.5">
              <div className="mb-2.5 flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
                  <Dumbbell className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15.5px] font-semibold leading-snug">{ex.name}</h3>
                  {ex.repRange && (
                    <p className="text-[11.5px] text-[#8E8E93]">{ex.repRange}</p>
                  )}
                </div>
              </div>

              <div
                className={`mb-1 grid gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93] ${
                  isEditing
                    ? 'grid-cols-[26px_1fr_1fr_40px_30px]'
                    : 'grid-cols-[28px_1fr_1fr_36px]'
                }`}
              >
                <span className="text-center">#</span>
                <span className="text-center">Charge</span>
                <span className="text-center">Reps</span>
                <span className="text-center">OK</span>
                {isEditing && <span />}
              </div>

              <div className="space-y-1.5">
                {ex.sets.map((s, idx) =>
                  isEditing ? (
                    <div
                      key={s.id}
                      className={`grid grid-cols-[26px_1fr_1fr_40px_30px] items-center gap-1.5 rounded-xl p-1 ${
                        s.completed
                          ? 'bg-success/15'
                          : 'bg-bg-light/70 dark:bg-fill-dark/45'
                      }`}
                    >
                      <span className="font-rounded text-center text-[13px] font-bold text-[#8E8E93] tabular-nums">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={s.weight_kg !== null && s.weight_kg !== undefined ? String(s.weight_kg) : ''}
                        onChange={(e) => {
                          const raw = e.target.value.replace(',', '.').trim();
                          if (raw === '') {
                            updateSet(ex.id, s.id, { weight_kg: null });
                            return;
                          }
                          const num = Number(raw);
                          if (Number.isFinite(num) && num >= 0) {
                            updateSet(ex.id, s.id, { weight_kg: num });
                          }
                        }}
                        placeholder="kg"
                        aria-label={`Charge série ${idx + 1}`}
                        className="font-rounded min-h-[42px] w-full rounded-[10px] bg-white px-2 text-center text-[15px] font-semibold tabular-nums outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={s.reps !== null && s.reps !== undefined ? String(s.reps) : ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          if (raw === '') {
                            updateSet(ex.id, s.id, { reps: null });
                            return;
                          }
                          const num = parseInt(raw, 10);
                          if (Number.isFinite(num) && num >= 0) {
                            updateSet(ex.id, s.id, { reps: num });
                          }
                        }}
                        placeholder="reps"
                        aria-label={`Répétitions série ${idx + 1}`}
                        className="font-rounded min-h-[42px] w-full rounded-[10px] bg-white px-2 text-center text-[15px] font-semibold tabular-nums outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
                      />
                      <button
                        type="button"
                        onClick={() => updateSet(ex.id, s.id, { completed: !s.completed })}
                        aria-label={s.completed ? 'Décocher série' : 'Valider série'}
                        className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full border-[1.8px] transition active:scale-90 ${
                          s.completed
                            ? 'border-success bg-success text-black'
                            : 'border-[#C7C7CC] text-[#8E8E93] dark:border-[#48484A]'
                        }`}
                      >
                        <Check className="h-4 w-4" strokeWidth={3} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSet(ex.id, s.id)}
                        aria-label="Supprimer la série"
                        className="flex h-10 w-7 items-center justify-center rounded-lg text-[#8E8E93] hover:text-[#FF453A]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div
                      key={s.id}
                      className={`grid grid-cols-[28px_1fr_1fr_36px] items-center gap-1.5 rounded-xl px-1.5 py-2.5 ${
                        s.completed
                          ? 'bg-success/10'
                          : 'bg-bg-light/60 opacity-60 dark:bg-fill-dark/40'
                      }`}
                    >
                      <span className="font-rounded text-center text-[13px] font-bold text-[#8E8E93] tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="font-rounded text-center text-[15px] font-semibold tabular-nums">
                        {s.weight_kg !== null && s.weight_kg !== undefined
                          ? s.weight_kg === 0
                            ? 'PDC'
                            : `${s.weight_kg} kg`
                          : '—'}
                      </span>
                      <span className="font-rounded text-center text-[15px] font-semibold tabular-nums">
                        {s.reps !== null && s.reps !== undefined ? `${s.reps}` : '—'}
                      </span>
                      <span
                        className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full ${
                          s.completed
                            ? 'bg-success/20 text-success'
                            : 'bg-fill-light text-[#8E8E93] dark:bg-fill-dark'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </span>
                    </div>
                  )
                )}
              </div>

              {isEditing && (
                <button
                  type="button"
                  onClick={() => addSet(ex.id)}
                  className="mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-fill-light/70 text-[13px] font-semibold text-accent active:opacity-60 dark:bg-fill-dark"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Ajouter une série</span>
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {/* Notes */}
      {(isEditing || (displayed.notes && displayed.notes.trim().length > 0)) && (
        <div className="ios-group p-3.5">
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
            Notes de séance
          </p>
          {isEditing ? (
            <textarea
              rows={3}
              value={draft.notes ?? ''}
              onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="Ressenti, fatigue, réglages machine…"
              className="w-full rounded-xl bg-bg-light p-3 text-[15px] outline-none placeholder:text-[#8E8E93] focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
            />
          ) : (
            <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-slate-700 dark:text-white/85">
              {displayed.notes}
            </p>
          )}
        </div>
      )}

      {/* Delete action (read-only mode only) */}
      {!isEditing && (
        <button
          type="button"
          onClick={() => setDeleteSheetOpen(true)}
          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 text-[14.5px] font-medium text-[#FF3B30] transition active:opacity-60 dark:text-[#FF453A]"
        >
          <Trash2 className="h-4 w-4" />
          <span>Supprimer cette séance</span>
        </button>
      )}

      <IOSActionSheet
        open={deleteSheetOpen}
        title="Supprimer cette séance ?"
        message={`La séance « ${workout.title} » du ${formatShortDate(workout.date)} sera définitivement supprimée.`}
        destructiveLabel="Supprimer"
        onConfirm={() => {
          setDeleteSheetOpen(false);
          void onDelete(workout.id);
        }}
        onCancel={() => setDeleteSheetOpen(false)}
      />
    </div>
  );
}
