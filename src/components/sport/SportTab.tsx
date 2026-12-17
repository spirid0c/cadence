import { ChevronRight, Dumbbell, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { RestTimerControls } from '../../hooks/useRestTimer';
import {
  getActiveWorkoutId,
  getRestPrefs,
  saveRestPrefs,
  setActiveWorkoutId,
  type RestPrefs,
} from '../../services/config';
import { deleteWorkout, saveWorkout } from '../../services/syncEngine';
import {
  deleteTemplate,
  loadTemplates,
  upsertTemplate,
} from '../../services/templates';
import type { Workout, WorkoutExercise, WorkoutTemplate } from '../../types';
import { formatDuration, formatShortDate, toDateKey } from '../../utils/date';
import { generateId } from '../../utils/id';
import {
  computeWorkoutPRs,
  computeWorkoutTotalVolume,
  getLastPerformance,
} from '../../utils/workout';
import { ActiveWorkoutView } from './ActiveWorkoutView';
import { TemplateFormModal } from './TemplateFormModal';
import {
  WorkoutSummaryModal,
  type WorkoutSummaryData,
} from './WorkoutSummaryModal';

interface SportTabProps {
  workouts: Workout[];
  restTimer: RestTimerControls;
  externalStartSignal?: number;
  onNotify?: (msg: string) => void;
}

export function SportTab({
  workouts,
  restTimer,
  externalStartSignal = 0,
  onNotify,
}: SportTabProps) {
  const [activeWorkoutId, setActiveIdState] = useState<string | null>(() =>
    getActiveWorkoutId()
  );
  const [templates, setTemplates] = useState<WorkoutTemplate[]>(() => loadTemplates());
  const [restPrefs, setRestPrefs] = useState<RestPrefs>(() => getRestPrefs());
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | null>(null);
  const [summaryData, setSummaryData] = useState<WorkoutSummaryData | null>(null);

  const activeWorkout = useMemo(
    () => workouts.find((w) => w.id === activeWorkoutId) ?? null,
    [workouts, activeWorkoutId]
  );

  const recentWorkouts = useMemo(
    () =>
      [...workouts]
        .filter((w) => w.id !== activeWorkoutId && Boolean(w.finished_at))
        .sort((a, b) => b.date.localeCompare(a.date) || b.started_at.localeCompare(a.started_at))
        .slice(0, 12),
    [workouts, activeWorkoutId]
  );

  const handleUpdateRestPrefs = (next: RestPrefs) => {
    setRestPrefs(next);
    saveRestPrefs(next);
  };

  const startFromTemplate = async (tpl?: WorkoutTemplate) => {
    const nowIso = new Date().toISOString();
    const exercises: WorkoutExercise[] = tpl
      ? tpl.exercises.map((ex) => {
          const lastPerf = getLastPerformance(ex.name, workouts);
          return {
            id: generateId(),
            name: ex.name,
            repRange: ex.repRange,
            restSeconds: ex.restSeconds,
            instructions: ex.instructions,
            progressionGoal: ex.progressionGoal,
            sets: Array.from({ length: ex.defaultSets }, () => ({
              id: generateId(),
              weight_kg: lastPerf?.suggestedWeight ?? null,
              reps: null,
              completed: false,
            })),
          };
        })
      : [
          {
            id: generateId(),
            name: 'Dips lestés (buste penché)',
            repRange: '4x5-8 (RIR 1-2)',
            restSeconds: 180,
            sets: [
              {
                id: generateId(),
                weight_kg:
                  getLastPerformance('Dips lestés (buste penché)', workouts)
                    ?.suggestedWeight ?? null,
                reps: null,
                completed: false,
              },
            ],
          },
        ];

    const newWorkout: Workout = {
      id: generateId(),
      date: toDateKey(),
      title: tpl ? tpl.name : 'Séance libre',
      template_id: tpl?.id,
      started_at: nowIso,
      exercises,
      notes: tpl?.notes ?? '',
      updated_at: nowIso,
    };

    await saveWorkout(newWorkout);
    setActiveWorkoutId(newWorkout.id);
    setActiveIdState(newWorkout.id);
  };

  useEffect(() => {
    if (externalStartSignal > 0 && !activeWorkoutId) {
      void startFromTemplate(undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalStartSignal]);

  const handleFinishWorkout = async (workout: Workout) => {
    const now = new Date();
    const duration =
      workout.duration_sec ??
      Math.max(
        60,
        Math.floor((now.getTime() - new Date(workout.started_at).getTime()) / 1000)
      );
    const finished: Workout = {
      ...workout,
      finished_at: workout.finished_at ?? now.toISOString(),
      duration_sec: duration,
    };

    await saveWorkout(finished);

    const completedSets = finished.exercises.reduce(
      (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
      0
    );
    const prs = computeWorkoutPRs(finished, workouts);
    const totalVolume = computeWorkoutTotalVolume(finished);

    restTimer.skip();
    setActiveWorkoutId(null);
    setActiveIdState(null);
    setSummaryData({
      title: finished.title,
      date: finished.date,
      durationSec: duration,
      totalVolume,
      completedSets,
      prs,
    });
  };

  const handleCancelWorkout = async (id: string) => {
    await deleteWorkout(id);
    restTimer.skip();
    setActiveWorkoutId(null);
    setActiveIdState(null);
  };

  if (activeWorkout) {
    return (
      <ActiveWorkoutView
        workout={activeWorkout}
        allWorkouts={workouts}
        restTimer={restTimer}
        restPrefs={restPrefs}
        onUpdateRestPrefs={handleUpdateRestPrefs}
        onChangeWorkout={saveWorkout}
        onFinishWorkout={handleFinishWorkout}
        onCancelWorkout={handleCancelWorkout}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="space-y-5 pb-6">
      {/* iOS Large Title */}
      <div className="pt-1">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
          Entraînement
        </p>
        <h2 className="text-[34px] font-bold leading-tight tracking-[-0.02em]">
          Sport
        </h2>
      </div>

      {/* Primary Hero Card */}
      <div className="ios-group p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wide text-accent">
              100 % hors ligne
            </p>
            <h3 className="mt-0.5 text-[18px] font-bold tracking-tight">
              Prêt pour ta séance ?
            </h3>
          </div>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/15 text-accent">
            <Dumbbell className="h-5 w-5" />
          </span>
        </div>
        <button
          type="button"
          onClick={() => void startFromTemplate(undefined)}
          className="mt-3.5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[15px] font-semibold text-accent-fg transition active:opacity-80"
        >
          <Play className="h-4 w-4 fill-current" />
          <span>Démarrer une séance libre</span>
        </button>
      </div>

      {/* Templates Inset Group */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between px-4">
          <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
            Modèles rapides
          </h3>
          <button
            type="button"
            onClick={() => {
              setEditingTemplate(null);
              setTemplateModalOpen(true);
            }}
            className="inline-flex min-h-[32px] items-center gap-1 text-[13px] font-semibold text-accent active:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Modèle</span>
          </button>
        </div>

        <div className="ios-group">
          {templates.map((tpl, idx) => (
            <div key={tpl.id}>
              {idx > 0 && <div className="ios-hairline ml-4" />}
              <div className="flex items-center pr-2">
                <button
                  type="button"
                  onClick={() => void startFromTemplate(tpl)}
                  className="flex min-h-[58px] min-w-0 flex-1 items-center justify-between gap-3 px-4 py-2.5 text-left transition active:bg-black/5 dark:active:bg-white/5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[15.5px] font-semibold truncate">{tpl.name}</p>
                      {(tpl.dayLabel || tpl.durationLabel) && (
                        <span className="shrink-0 rounded-full bg-fill-light px-2 py-0.5 text-[10.5px] font-medium text-[#8E8E93] dark:bg-fill-dark">
                          {[tpl.dayLabel, tpl.durationLabel].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-[#8E8E93] truncate">
                      {tpl.exercises.map((e) => e.name).join(' · ')}
                    </p>
                  </div>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                    <Play className="h-3.5 w-3.5 fill-current" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingTemplate(tpl);
                    setTemplateModalOpen(true);
                  }}
                  aria-label={`Modifier ${tpl.name}`}
                  className="flex h-11 w-10 shrink-0 items-center justify-center rounded-full text-[#8E8E93] transition active:opacity-60"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Workouts Inset Group */}
      <section className="space-y-1.5">
        <h3 className="px-4 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
          Séances récentes
        </h3>

        {recentWorkouts.length === 0 ? (
          <div className="ios-group p-6 text-center text-[13px] text-[#8E8E93]">
            Aucune séance terminée pour le moment.
          </div>
        ) : (
          <div className="ios-group">
            {recentWorkouts.map((wk, idx) => {
              const totalSets = wk.exercises.reduce(
                (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
                0
              );
              return (
                <div key={wk.id}>
                  {idx > 0 && <div className="ios-hairline ml-4" />}
                  <div className="flex items-center pr-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveWorkoutId(wk.id);
                        setActiveIdState(wk.id);
                      }}
                      className="flex min-h-[56px] min-w-0 flex-1 items-center justify-between gap-2 px-4 py-2 text-left transition active:bg-black/5 dark:active:bg-white/5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[15px] font-semibold truncate">
                            {wk.title}
                          </span>
                          <span className="shrink-0 text-[12.5px] text-[#8E8E93] tabular-nums">
                            {formatShortDate(wk.date)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[12.5px] text-[#8E8E93] truncate tabular-nums">
                          {wk.exercises.length} exo{wk.exercises.length > 1 ? 's' : ''} ·{' '}
                          {totalSets} série{totalSets > 1 ? 's' : ''}
                          {wk.duration_sec ? ` · ${formatDuration(wk.duration_sec)}` : ''}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#C7C7CC] dark:text-[#48484A]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void deleteWorkout(wk.id)}
                      aria-label="Supprimer séance"
                      className="flex h-11 w-10 shrink-0 items-center justify-center rounded-full text-[#8E8E93] transition hover:text-[#FF453A] active:opacity-60"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <TemplateFormModal
        open={templateModalOpen}
        initialTemplate={editingTemplate}
        onClose={() => setTemplateModalOpen(false)}
        onSave={(tpl) => setTemplates(upsertTemplate(tpl))}
        onDelete={(id) => setTemplates(deleteTemplate(id))}
      />

      <WorkoutSummaryModal
        summary={summaryData}
        onClose={() => setSummaryData(null)}
      />
    </div>
  );
}
