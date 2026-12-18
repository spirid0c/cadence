import {
  ChevronDown,
  ChevronRight,
  Dumbbell,
  History,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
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
  buildPreFilledSets,
  computeWorkoutPRs,
  computeWorkoutTotalVolume,
  finalizeWorkoutExercises,
} from '../../utils/workout';
import { ModalSheet } from '../layout/ModalSheet';
import { ActiveWorkoutView } from './ActiveWorkoutView';
import { TemplateFormModal } from './TemplateFormModal';
import { WorkoutDetailView } from './WorkoutDetailView';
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

const PREFERRED_TEMPLATE_ORDER = ['tpl-pecs-dos', 'tpl-bras-epaules', 'tpl-jambes'];

function getLauncherLabel(tpl: WorkoutTemplate): string {
  if (tpl.id === 'tpl-jambes') return 'Jambes';
  return tpl.name;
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
  const [viewingWorkoutId, setViewingWorkoutId] = useState<string | null>(null);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>(() => loadTemplates());
  const [restPrefs, setRestPrefs] = useState<RestPrefs>(() => getRestPrefs());
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | null>(null);
  const [summaryData, setSummaryData] = useState<WorkoutSummaryData | null>(null);

  const activeWorkout = useMemo(
    () => workouts.find((w) => w.id === activeWorkoutId && !w.finished_at) ?? null,
    [workouts, activeWorkoutId]
  );

  // If activeWorkoutId pointed to an already-finished or deleted workout, clear it cleanly
  useEffect(() => {
    if (!activeWorkoutId) return;
    const found = workouts.find((w) => w.id === activeWorkoutId);
    if (found && found.finished_at) {
      setActiveWorkoutId(null);
      setActiveIdState(null);
    }
  }, [workouts, activeWorkoutId]);

  const viewingWorkout = useMemo(
    () => workouts.find((w) => w.id === viewingWorkoutId) ?? null,
    [workouts, viewingWorkoutId]
  );

  const orderedTemplates = useMemo(() => {
    return [...templates].sort((a, b) => {
      const ia = PREFERRED_TEMPLATE_ORDER.indexOf(a.id);
      const ib = PREFERRED_TEMPLATE_ORDER.indexOf(b.id);
      const ra = ia === -1 ? 99 : ia;
      const rb = ib === -1 ? 99 : ib;
      return ra - rb;
    });
  }, [templates]);

  const recentWorkouts = useMemo(
    () =>
      [...workouts]
        .filter((w) => w.id !== activeWorkoutId && Boolean(w.finished_at))
        .sort((a, b) => b.date.localeCompare(a.date) || b.started_at.localeCompare(a.started_at)),
    [workouts, activeWorkoutId]
  );

  const handleUpdateRestPrefs = (next: RestPrefs) => {
    setRestPrefs(next);
    saveRestPrefs(next);
  };

  const startFromTemplate = async (tpl?: WorkoutTemplate) => {
    setLauncherOpen(false);
    setViewingWorkoutId(null);

    const nowIso = new Date().toISOString();
    const exercises: WorkoutExercise[] = tpl
      ? tpl.exercises.map((ex) => ({
          id: generateId(),
          name: ex.name,
          repRange: ex.repRange,
          restSeconds: ex.restSeconds,
          instructions: ex.instructions,
          progressionGoal: ex.progressionGoal,
          sets: buildPreFilledSets(ex.name, ex.defaultSets, workouts),
        }))
      : [];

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
      setLauncherOpen(true);
    }
  }, [externalStartSignal, activeWorkoutId]);

  const handleFinishWorkout = async (workout: Workout) => {
    const now = new Date();
    const duration =
      workout.duration_sec ??
      Math.max(
        60,
        Math.floor((now.getTime() - new Date(workout.started_at).getTime()) / 1000)
      );
    const finalizedExercises = finalizeWorkoutExercises(
      workout.exercises,
      workouts,
      workout.id
    );
    const finished: Workout = {
      ...workout,
      exercises: finalizedExercises,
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

  if (viewingWorkout) {
    return (
      <WorkoutDetailView
        workout={viewingWorkout}
        onClose={() => setViewingWorkoutId(null)}
        onSaveEdited={async (updated) => {
          await saveWorkout(updated);
          onNotify?.('Séance mise à jour.');
        }}
        onDelete={async (id) => {
          await deleteWorkout(id);
          setViewingWorkoutId(null);
          onNotify?.('Séance supprimée.');
        }}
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

      {/* Single Primary CTA */}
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
          onClick={() => setLauncherOpen(true)}
          className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 text-[16px] font-semibold text-accent-fg shadow-sm transition active:scale-[0.98] active:opacity-85"
        >
          <Play className="h-4 w-4 fill-current" />
          <span>Nouvelle séance</span>
        </button>
      </div>

      {/* Collapsible History Accordion (collapsed by default) */}
      <section>
        <div className="ios-group overflow-hidden">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            aria-expanded={historyOpen}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition active:bg-black/5 dark:active:bg-white/5"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-fill-light text-accent dark:bg-fill-dark">
                <History className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[15.5px] font-semibold leading-tight">
                  Historique des séances ({recentWorkouts.length})
                </p>
                <p className="mt-0.5 text-[12px] text-[#8E8E93] truncate">
                  {recentWorkouts.length > 0
                    ? `Dernière : ${recentWorkouts[0].title} · ${formatShortDate(recentWorkouts[0].date)}`
                    : 'Aucune séance enregistrée'}
                </p>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#8E8E93] transition-transform duration-200 ${
                historyOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {historyOpen && (
            <div>
              <div className="ios-hairline" />
              {recentWorkouts.length === 0 ? (
                <p className="p-5 text-center text-[13px] text-[#8E8E93]">
                  Aucune séance terminée pour le moment.
                </p>
              ) : (
                recentWorkouts.map((wk, idx) => {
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
                          onClick={() => setViewingWorkoutId(wk.id)}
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
                          aria-label={`Supprimer ${wk.title}`}
                          className="flex h-11 w-10 shrink-0 items-center justify-center rounded-full text-[#8E8E93] transition hover:text-[#FF453A] active:opacity-60"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </section>

      {/* New Workout Quick Launcher Bottom Sheet */}
      <ModalSheet
        open={launcherOpen}
        onClose={() => setLauncherOpen(false)}
        title="Nouvelle séance"
        subtitle="Choisis ton programme ou pars d'une séance libre"
        bgMode="grouped"
      >
        <div className="space-y-4">
          <div className="ios-group">
            {orderedTemplates.map((tpl, idx) => (
              <div key={tpl.id}>
                {idx > 0 && <div className="ios-hairline ml-4" />}
                <div className="flex items-center pr-2">
                  <button
                    type="button"
                    onClick={() => void startFromTemplate(tpl)}
                    className="flex min-h-[62px] min-w-0 flex-1 items-center justify-between gap-3 px-4 py-2.5 text-left transition active:bg-black/5 dark:active:bg-white/5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-[16px] font-semibold truncate">
                          {getLauncherLabel(tpl)}
                        </p>
                        {(tpl.dayLabel || tpl.durationLabel) && (
                          <span className="shrink-0 rounded-full bg-fill-light px-2 py-0.5 text-[10.5px] font-medium text-[#8E8E93] dark:bg-fill-dark">
                            {[tpl.dayLabel, tpl.durationLabel].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[12px] text-[#8E8E93] truncate">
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
                      setLauncherOpen(false);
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

            <div className="ios-hairline ml-4" />

            {/* 4. Séance libre */}
            <button
              type="button"
              onClick={() => void startFromTemplate(undefined)}
              className="flex min-h-[62px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition active:bg-black/5 dark:active:bg-white/5"
            >
              <div className="min-w-0">
                <p className="text-[16px] font-semibold">Séance libre</p>
                <p className="mt-0.5 text-[12px] text-[#8E8E93]">
                  Séance vierge · ajoute tes exercices au fil de l'eau
                </p>
              </div>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
                <Sparkles className="h-4 w-4" />
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setLauncherOpen(false);
              setEditingTemplate(null);
              setTemplateModalOpen(true);
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 text-[14px] font-semibold text-accent active:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>Créer un modèle personnalisé</span>
          </button>
        </div>
      </ModalSheet>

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
