import { ChevronDown, ChevronRight, Flame, Minus, Plus, Trophy, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ThemeMode } from '../../services/config';
import type { PaletteDefinition } from '../../services/palettes';
import { deleteGoal, saveGoal, updateGoalValue } from '../../services/syncEngine';
import type { Goal, Task, Workout } from '../../types';
import {
  addDays,
  formatDayFull,
  formatDayShort,
  formatShortDate,
  getLastNDays,
  getWeekStartMonday,
  toDateKey,
} from '../../utils/date';
import {
  countWorkoutsLastNDays,
  getExerciseHistory,
  getTopPersonalRecords,
  getUniqueExerciseNames,
  getWeeklyWorkoutStreak,
  type ProgressionMetric,
} from '../../utils/workout';
import { IOSSegmentedControl } from '../ios/IOSSegmentedControl';
import { ModalSheet } from '../layout/ModalSheet';
import { GoalFormModal } from './GoalFormModal';

interface EvolutionTabProps {
  tasks: Task[];
  workouts: Workout[];
  goals: Goal[];
  theme: ThemeMode;
  paletteDef: PaletteDefinition;
}

function getSmartStep(goal: Goal): number {
  const unitLower = goal.unit.trim().toLowerCase();
  if (unitLower === 'kg') return 2.5;
  if (goal.target_value >= 100) return 10;
  if (goal.target_value >= 40) return 5;
  return 1;
}

interface HeatmapCell {
  dateKey: string;
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
  tasksDone: number;
  tasksTotal: number;
  workoutsCount: number;
}

const HEATMAP_OPACITY: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: '',
  1: 'rgb(var(--color-accent) / 0.28)',
  2: 'rgb(var(--color-accent) / 0.52)',
  3: 'rgb(var(--color-accent) / 0.76)',
  4: 'rgb(var(--color-accent) / 1)',
};

function ActivityRingCircle({
  radius,
  pct,
  color,
  trackColor,
  strokeWidth = 10,
}: {
  radius: number;
  pct: number;
  color: string;
  trackColor: string;
  strokeWidth?: number;
}) {
  const c = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = c - (clamped / 100) * c;

  return (
    <>
      <circle
        cx="58"
        cy="58"
        r={radius}
        fill="none"
        stroke={trackColor}
        strokeWidth={strokeWidth}
      />
      <circle
        cx="58"
        cy="58"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        className="transition-all duration-500"
      />
    </>
  );
}

type EvolutionSubView = 'activity' | 'muscu' | 'goals';

export function EvolutionTab({
  tasks,
  workouts,
  goals,
  theme,
  paletteDef,
}: EvolutionTabProps) {
  const [subView, setSubView] = useState<EvolutionSubView>('activity');
  const [heatmapOpen, setHeatmapOpen] = useState(false);
  const exerciseNames = useMemo(() => getUniqueExerciseNames(workouts), [workouts]);
  const [selectedExercise, setSelectedExercise] = useState<string>(
    () => exerciseNames[0] ?? 'Dips lestés (buste penché)'
  );
  const [metric, setMetric] = useState<ProgressionMetric>('max_weight');
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [selectedCell, setSelectedCell] = useState<HeatmapCell | null>(null);
  const [repayDebt, setRepayDebt] = useState<Goal | null>(null);
  const [repayAmount, setRepayAmount] = useState('');

  useEffect(() => {
    if (exerciseNames.length > 0 && !exerciseNames.includes(selectedExercise)) {
      setSelectedExercise(exerciseNames[0]);
    }
  }, [exerciseNames, selectedExercise]);

  const regularTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.category !== 'Idées' &&
          Boolean(t.date && t.date.trim() !== '') &&
          t.status !== 'inbox'
      ),
    [tasks]
  );

  const accentHex =
    theme === 'dark' ? paletteDef.accentDark : paletteDef.accentLight;
  const successHex =
    theme === 'dark' ? paletteDef.successDark : paletteDef.successLight;
  const tooltipBg = theme === 'dark' ? '#2C2C2E' : '#FFFFFF';
  const tooltipBorder = theme === 'dark' ? '#38383A' : '#E5E7EB';
  const tooltipText = theme === 'dark' ? '#FFFFFF' : '#0F172A';

  // 7-day productivity stats & prior 7d delta
  const today = toDateKey();
  const last14Days = useMemo(() => getLastNDays(14, today), [today]);
  const prior7Days = useMemo(() => last14Days.slice(0, 7), [last14Days]);
  const last7Days = useMemo(() => last14Days.slice(7), [last14Days]);

  const productivityData = useMemo(() => {
    return last7Days.map((dateKey) => {
      const dayTasks = regularTasks.filter((t) => t.date === dateKey);
      const done = dayTasks.filter((t) => t.completed).length;
      const total = dayTasks.length;
      const rate = total > 0 ? Math.round((done / total) * 100) : 0;
      const { label } = formatDayShort(dateKey);
      return {
        date: dateKey,
        day: label.slice(0, 3),
        rate,
        done,
        total,
      };
    });
  }, [last7Days, regularTasks]);

  const tasks7dRate = useMemo(() => {
    const totals = productivityData.reduce(
      (acc, d) => ({ done: acc.done + d.done, total: acc.total + d.total }),
      { done: 0, total: 0 }
    );
    return totals.total > 0 ? Math.round((totals.done / totals.total) * 100) : 0;
  }, [productivityData]);

  const tasks7dDelta = useMemo(() => {
    const priorSet = new Set(prior7Days);
    const priorTasks = regularTasks.filter((t) => priorSet.has(t.date));
    if (priorTasks.length === 0) return null;
    const priorDone = priorTasks.filter((t) => t.completed).length;
    const priorRate = Math.round((priorDone / priorTasks.length) * 100);
    return tasks7dRate - priorRate;
  }, [prior7Days, regularTasks, tasks7dRate]);

  // Sport 30d & streak
  const workouts30d = useMemo(() => countWorkoutsLastNDays(workouts, 30), [workouts]);
  const weeklyStreak = useMemo(() => getWeeklyWorkoutStreak(workouts), [workouts]);
  const sportRingPct = Math.min(100, Math.round((workouts30d / 12) * 100));

  // Top Personal Records
  const topRecords = useMemo(() => getTopPersonalRecords(workouts, 6), [workouts]);

  // Split Dettes vs Regular Goals
  const debtGoals = useMemo(
    () => goals.filter((g) => g.category === 'Dettes'),
    [goals]
  );

  const { totalDebtTarget, totalDebtRepaid, totalDebtRemaining, debtRepaidPct } =
    useMemo(() => {
      const target = debtGoals.reduce((acc, g) => acc + g.target_value, 0);
      const repaid = debtGoals.reduce(
        (acc, g) => acc + Math.min(g.target_value, g.current_value),
        0
      );
      const remaining = Math.max(0, Math.round((target - repaid) * 10) / 10);
      const pct = target > 0 ? Math.round((repaid / target) * 100) : 0;
      return {
        totalDebtTarget: target,
        totalDebtRepaid: repaid,
        totalDebtRemaining: remaining,
        debtRepaidPct: pct,
      };
    }, [debtGoals]);

  const activeGoals = useMemo(
    () =>
      goals.filter(
        (g) =>
          g.category !== 'Dettes' && (g.status === 'active' || g.status === 'completed')
      ),
    [goals]
  );

  const goalsAvgPct = useMemo(() => {
    const activeOnly = activeGoals.filter((g) => g.status === 'active');
    if (activeOnly.length === 0) return debtRepaidPct;
    const sum = activeOnly.reduce((acc, g) => {
      const pct = g.target_value > 0 ? Math.min(1, g.current_value / g.target_value) : 0;
      return acc + pct;
    }, 0);
    return Math.round((sum / activeOnly.length) * 100);
  }, [activeGoals, debtRepaidPct]);

  // Exercise progression chart data + headline + delta
  const exerciseHistory = useMemo(
    () => getExerciseHistory(selectedExercise, workouts, metric),
    [selectedExercise, workouts, metric]
  );

  const latestExerciseVal =
    exerciseHistory.length > 0
      ? exerciseHistory[exerciseHistory.length - 1].value
      : null;

  const exerciseDelta = useMemo(() => {
    if (exerciseHistory.length < 2) return null;
    const first = exerciseHistory[0].value;
    const last = exerciseHistory[exerciseHistory.length - 1].value;
    return Math.round((last - first) * 10) / 10;
  }, [exerciseHistory]);

  const metricUnit = metric === 'volume' ? 'kg vol.' : 'kg';

  // 10-week (70-day) Activity Heatmap aligned Mon -> Sun
  const heatmapWeeks = useMemo(() => {
    const currentMonday = getWeekStartMonday(today);
    const startMonday = addDays(currentMonday, -9 * 7);

    const taskStats = new Map<string, { done: number; total: number }>();
    for (const t of regularTasks) {
      const entry = taskStats.get(t.date) ?? { done: 0, total: 0 };
      entry.total += 1;
      if (t.completed) entry.done += 1;
      taskStats.set(t.date, entry);
    }

    const workoutCountByDate = new Map<string, number>();
    for (const wk of workouts) {
      if (!wk.finished_at) continue;
      workoutCountByDate.set(wk.date, (workoutCountByDate.get(wk.date) ?? 0) + 1);
    }

    const weeks: HeatmapCell[][] = [];
    for (let w = 0; w < 10; w++) {
      const col: HeatmapCell[] = [];
      for (let d = 0; d < 7; d++) {
        const dateKey = addDays(startMonday, w * 7 + d);
        const isFuture = dateKey > today;
        const ts = taskStats.get(dateKey) ?? { done: 0, total: 0 };
        const wCount = workoutCountByDate.get(dateKey) ?? 0;

        let level: 0 | 1 | 2 | 3 | 4 = 0;
        if (!isFuture) {
          let score = 0;
          if (ts.total > 0) {
            const ratio = ts.done / ts.total;
            if (ratio >= 0.85) score += 2;
            else if (ratio > 0) score += 1;
          }
          if (wCount > 0) score += 2;
          level = Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
        }

        col.push({
          dateKey,
          level,
          isFuture,
          tasksDone: ts.done,
          tasksTotal: ts.total,
          workoutsCount: wCount,
        });
      }
      weeks.push(col);
    }
    return weeks;
  }, [regularTasks, workouts, today]);

  const handleApplyRepayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!repayDebt) return;
    const val = Number(repayAmount.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) return;
    const nextRepaid = Math.min(repayDebt.target_value, repayDebt.current_value + val);
    await updateGoalValue(repayDebt, nextRepaid);
    setRepayDebt(null);
    setRepayAmount('');
  };

  return (
    <div className="space-y-4 pb-8">
      {/* iOS Large Title */}
      <div className="pt-1">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
          Évolution
        </p>
        <h2 className="text-[34px] font-bold leading-tight tracking-[-0.02em]">
          Résumé
        </h2>
      </div>

      {/* Apple Fitness Activity Rings Hero Card */}
      <section className="ios-group p-4">
        <div className="flex items-center gap-4">
          <svg
            width="116"
            height="116"
            viewBox="0 0 116 116"
            className="shrink-0 -rotate-90"
            aria-label="Anneaux d'activité"
          >
            <ActivityRingCircle
              radius={49}
              pct={tasks7dRate}
              color="#FA114F"
              trackColor="rgba(250, 17, 79, 0.22)"
            />
            <ActivityRingCircle
              radius={36}
              pct={sportRingPct}
              color="#A6FF00"
              trackColor="rgba(166, 255, 0, 0.2)"
            />
            <ActivityRingCircle
              radius={23}
              pct={goalsAvgPct}
              color="#00D2FF"
              trackColor="rgba(0, 210, 255, 0.22)"
            />
          </svg>

          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#FA114F]">
                Tâches (7j)
              </p>
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="font-rounded text-[19px] font-bold leading-none">
                  {tasks7dRate}%
                </span>
                {tasks7dDelta !== null && (
                  <span className="text-[11px] font-medium text-[#8E8E93]">
                    {tasks7dDelta >= 0 ? `+${tasks7dDelta}%` : `${tasks7dDelta}%`}
                  </span>
                )}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#A6FF00]">
                Sport (30j)
              </p>
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="font-rounded text-[19px] font-bold leading-none">
                  {workouts30d}/12
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#FF9F0A]">
                  <Flame className="h-3 w-3" />
                  {weeklyStreak} sem.
                </span>
              </div>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#00D2FF]">
                {activeGoals.length > 0 ? 'Objectifs' : 'Dettes remb.'}
              </p>
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="font-rounded text-[19px] font-bold leading-none">
                  {goalsAvgPct}%
                </span>
                <span className="text-[11px] text-[#8E8E93]">
                  {activeGoals.length > 0
                    ? `${activeGoals.filter((g) => g.status === 'active').length} actif`
                    : `${totalDebtRepaid} / ${totalDebtTarget} €`}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Sub-views switcher to keep Résumé airy */}
      <IOSSegmentedControl<EvolutionSubView>
        value={subView}
        onChange={setSubView}
        options={[
          { id: 'activity', label: 'Activité' },
          { id: 'muscu', label: 'Muscu' },
          { id: 'goals', label: 'Objectifs' },
        ]}
      />

      {/* SUB-VIEW 1: ACTIVITÉ */}
      {subView === 'activity' && (
        <>
          {/* Chart 1: Apple Health Style Productivity */}
          <section className="ios-group p-4">
            <div className="mb-3 flex items-end justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                  Moyenne 7 jours
                </p>
                <p className="font-rounded text-[28px] font-bold leading-tight tabular-nums">
                  {tasks7dRate}{' '}
                  <span className="text-[16px] font-semibold text-[#8E8E93]">%</span>
                </p>
              </div>
              <span className="text-[12px] font-medium text-[#8E8E93]">Productivité</span>
            </div>

            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={productivityData}
                  margin={{ top: 6, right: -14, left: 4, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="2 4"
                    vertical={false}
                    stroke="#8E8E93"
                    strokeOpacity={0.22}
                  />
                  <XAxis
                    dataKey="day"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#8E8E93' }}
                  />
                  <YAxis
                    orientation="right"
                    domain={[0, 100]}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: '#8E8E93' }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(142, 142, 147, 0.12)' }}
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: tooltipText,
                    }}
                    formatter={(value: number, _name, item) => {
                      const payload = item?.payload as { done?: number; total?: number } | undefined;
                      return [
                        `${value}% (${payload?.done ?? 0}/${payload?.total ?? 0})`,
                        'Complétion',
                      ];
                    }}
                  />
                  <Bar dataKey="rate" fill={successHex} radius={[4, 4, 4, 4]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Collapsible 10-Week Heatmap Accordion */}
          <section className="ios-group overflow-hidden">
            <button
              type="button"
              onClick={() => setHeatmapOpen((v) => !v)}
              aria-expanded={heatmapOpen}
              className="flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition active:bg-black/5 dark:active:bg-white/5"
            >
              <div>
                <p className="text-[15px] font-semibold leading-tight">
                  Régularité · 10 semaines
                </p>
                <p className="text-[11.5px] text-[#8E8E93]">Tâches & séances combinées</p>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#8E8E93] transition-transform duration-200 ${
                  heatmapOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {heatmapOpen && (
              <div className="border-t border-black/5 p-4 dark:border-white/10">
                <div className="mb-2.5 flex items-center justify-end gap-1 text-[10px] text-[#8E8E93]">
                  <span>Moins</span>
                  {([0, 1, 2, 3, 4] as const).map((lvl) => (
                    <span
                      key={lvl}
                      className={`h-2.5 w-2.5 rounded-[3px] ${
                        lvl === 0 ? 'bg-fill-light dark:bg-fill-dark' : ''
                      }`}
                      style={lvl > 0 ? { backgroundColor: HEATMAP_OPACITY[lvl] } : undefined}
                    />
                  ))}
                  <span>Plus</span>
                </div>

                <div className="grid grid-cols-10 gap-1.5">
                  {heatmapWeeks.map((week, wIdx) => (
                    <div key={wIdx} className="grid grid-rows-7 gap-1.5">
                      {week.map((cell) => {
                        const isSelected = selectedCell?.dateKey === cell.dateKey;
                        return (
                          <button
                            key={cell.dateKey}
                            type="button"
                            disabled={cell.isFuture}
                            onClick={() => setSelectedCell(cell)}
                            aria-label={cell.dateKey}
                            className={`aspect-square w-full rounded-[4px] transition ${
                              cell.isFuture
                                ? 'opacity-25 bg-fill-light dark:bg-fill-dark'
                                : cell.level === 0
                                  ? 'bg-fill-light/80 dark:bg-fill-dark'
                                  : ''
                            } ${isSelected ? 'ring-2 ring-accent ring-offset-1 ring-offset-card-dark' : ''}`}
                            style={
                              !cell.isFuture && cell.level > 0
                                ? { backgroundColor: HEATMAP_OPACITY[cell.level] }
                                : undefined
                            }
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>

                {selectedCell && (
                  <div className="mt-2.5 flex items-center justify-between rounded-xl bg-bg-light px-3 py-1.5 text-[11.5px] text-slate-600 dark:bg-fill-dark dark:text-white/85 tabular-nums">
                    <span className="font-semibold">{formatDayFull(selectedCell.dateKey)}</span>
                    <span>
                      {selectedCell.tasksDone}/{selectedCell.tasksTotal} tâches ·{' '}
                      {selectedCell.workoutsCount} séance
                      {selectedCell.workoutsCount > 1 ? 's' : ''}
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}

      {/* SUB-VIEW 2: MUSCU */}
      {subView === 'muscu' && (
        <>
          {/* Chart 2: Apple Health Style Sport Progression */}
          <section className="ios-group p-4">
            <div className="mb-3 space-y-2.5">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                    Dernière mesure
                  </p>
                  <p className="font-rounded text-[28px] font-bold leading-tight tabular-nums">
                    {latestExerciseVal !== null ? latestExerciseVal : '—'}{' '}
                    <span className="text-[15px] font-semibold text-[#8E8E93]">
                      {latestExerciseVal !== null ? metricUnit : ''}
                    </span>
                  </p>
                </div>
                {exerciseDelta !== null && (
                  <span
                    className={`rounded-full px-2.5 py-1 text-[12px] font-semibold tabular-nums ${
                      exerciseDelta >= 0
                        ? 'bg-success/15 text-success'
                        : 'bg-[#FF453A]/15 text-[#FF453A]'
                    }`}
                  >
                    {exerciseDelta >= 0 ? `+${exerciseDelta}` : exerciseDelta} {metricUnit}
                  </span>
                )}
              </div>

              <select
                value={selectedExercise}
                onChange={(e) => setSelectedExercise(e.target.value)}
                aria-label="Choisir un exercice"
                className="min-h-[42px] w-full rounded-[10px] bg-bg-light px-3 text-[15px] font-medium outline-none dark:bg-fill-dark"
              >
                {exerciseNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              <IOSSegmentedControl<ProgressionMetric>
                value={metric}
                onChange={setMetric}
                options={[
                  { id: 'max_weight', label: 'Charge max' },
                  { id: 'epley_1rm', label: '1RM estimé' },
                  { id: 'volume', label: 'Volume' },
                ]}
              />
            </div>

            {exerciseHistory.length === 0 ? (
              <div className="flex h-44 items-center justify-center rounded-xl bg-bg-light text-[13px] text-[#8E8E93] dark:bg-fill-dark">
                Pas encore de séries validées pour cet exercice.
              </div>
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={exerciseHistory}
                    margin={{ top: 8, right: -8, left: 4, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="accentGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={accentHex} stopOpacity={0.34} />
                        <stop offset="95%" stopColor={accentHex} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="2 4"
                      vertical={false}
                      stroke="#8E8E93"
                      strokeOpacity={0.22}
                    />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11, fill: '#8E8E93' }}
                    />
                    <YAxis
                      orientation="right"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11, fill: '#8E8E93' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderColor: tooltipBorder,
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: tooltipText,
                      }}
                      formatter={(value: number) => [`${value} ${metricUnit}`, selectedExercise]}
                    />
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke={accentHex}
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#accentGradient)"
                      dot={{ r: 3.5, fill: accentHex, strokeWidth: 0 }}
                      activeDot={{ r: 5.5, fill: successHex }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Personal Records Grid */}
          {topRecords.length > 0 && (
            <section className="space-y-2">
              <h3 className="px-4 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                Records Personnels
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {topRecords.map((pr) => (
                  <div key={pr.name} className="ios-group p-3.5">
                    <div className="flex items-center gap-1.5 text-[#FF9F0A]">
                      <Trophy className="h-3.5 w-3.5 shrink-0" />
                      <span className="text-[12.5px] font-semibold text-slate-700 dark:text-white/90 truncate">
                        {pr.name}
                      </span>
                    </div>
                    <p className="font-rounded mt-2 text-[22px] font-bold leading-none tabular-nums">
                      {pr.weight_kg}{' '}
                      <span className="text-[13px] font-semibold text-[#8E8E93]">
                        kg × {pr.reps}
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] text-[#8E8E93] tabular-nums">
                      1RM {pr.est1RM} kg · {formatShortDate(pr.date)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* SUB-VIEW 3: OBJECTIFS & DETTES */}
      {subView === 'goals' && (
        <>
          {/* Dettes à rembourser */}
          {debtGoals.length > 0 && (
            <section className="space-y-1.5">
              <div className="flex items-center justify-between px-4">
                <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                  Dettes à rembourser
                </h3>
                <span className="text-[12px] font-semibold text-[#FF9F0A] tabular-nums">
                  Reste {totalDebtRemaining.toLocaleString('fr-FR')} €
                </span>
              </div>

              <div className="ios-group">
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FF9F0A]/15 text-[#FF9F0A]">
                      <Wallet className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-[12px] font-medium text-[#8E8E93]">Total restant</p>
                      <p className="font-rounded text-[22px] font-bold leading-tight tabular-nums">
                        {totalDebtRemaining.toLocaleString('fr-FR')} €
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-fill-light px-2.5 py-1 text-[11.5px] font-semibold text-[#8E8E93] tabular-nums dark:bg-fill-dark">
                    {debtRepaidPct}% remboursé
                  </span>
                </div>

                {debtGoals.map((debt) => {
                  const remaining = Math.max(
                    0,
                    Math.round((debt.target_value - debt.current_value) * 10) / 10
                  );
                  const pct =
                    debt.target_value > 0
                      ? Math.min(100, Math.round((debt.current_value / debt.target_value) * 100))
                      : 0;

                  return (
                    <div key={debt.id}>
                      <div className="ios-hairline ml-4" />
                      <div className="px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGoal(debt);
                              setGoalModalOpen(true);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <p className="text-[14.5px] font-semibold truncate">{debt.title}</p>
                            <p className="mt-0.5 text-[12px] text-[#8E8E93] tabular-nums">
                              {remaining === 0
                                ? 'Remboursé intégralement'
                                : `Reste ${remaining} € sur ${debt.target_value} €`}
                            </p>
                          </button>

                          {remaining > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setRepayDebt(debt);
                                setRepayAmount('');
                              }}
                              className="min-h-[34px] shrink-0 rounded-full bg-accent/15 px-3 text-[12px] font-semibold text-accent transition active:opacity-65"
                            >
                              Rembourser
                            </button>
                          )}
                        </div>

                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-fill-light dark:bg-fill-dark">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              remaining === 0 ? 'bg-success' : 'bg-[#FF9F0A]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Goals Inset Grouped List */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between px-4">
              <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                Objectifs
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingGoal(null);
                  setGoalModalOpen(true);
                }}
                className="inline-flex min-h-[32px] items-center gap-1 text-[13px] font-semibold text-accent active:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Objectif</span>
              </button>
            </div>

            {activeGoals.length === 0 ? (
              <div className="ios-group p-5 text-center text-[13px] text-[#8E8E93]">
                Aucun autre objectif configuré.
              </div>
            ) : (
              <div className="ios-group">
                {activeGoals.map((goal, idx) => {
                  const pct =
                    goal.target_value > 0
                      ? Math.min(100, Math.round((goal.current_value / goal.target_value) * 100))
                      : 0;
                  const step = getSmartStep(goal);

                  return (
                    <div key={goal.id}>
                      {idx > 0 && <div className="ios-hairline ml-4" />}
                      <div className="p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGoal(goal);
                              setGoalModalOpen(true);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-[15px] font-semibold truncate">{goal.title}</p>
                              <p className="mt-0.5 text-[12.5px] text-[#8E8E93] tabular-nums">
                                {goal.current_value} / {goal.target_value} {goal.unit} · {pct}%
                              </p>
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-[#C7C7CC] dark:text-[#48484A]" />
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void updateGoalValue(goal, goal.current_value - step)
                              }
                              aria-label={`Diminuer ${goal.title}`}
                              className="flex h-9 w-9 items-center justify-center rounded-full bg-fill-light text-slate-700 transition active:scale-90 dark:bg-fill-dark dark:text-white"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void updateGoalValue(goal, goal.current_value + step)
                              }
                              aria-label={`Augmenter ${goal.title}`}
                              className="flex h-9 w-9 items-center justify-center rounded-full bg-accent/15 text-accent transition active:scale-90"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-fill-light dark:bg-fill-dark">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              pct >= 100 ? 'bg-success' : 'bg-accent'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      <GoalFormModal
        open={goalModalOpen}
        initialGoal={editingGoal}
        onClose={() => setGoalModalOpen(false)}
        onSave={saveGoal}
        onDelete={deleteGoal}
      />

      {/* Debt partial repayment sheet */}
      <ModalSheet
        open={Boolean(repayDebt)}
        onClose={() => setRepayDebt(null)}
        title={repayDebt ? `Rembourser : ${repayDebt.title}` : 'Rembourser'}
        subtitle={
          repayDebt
            ? `Reste ${Math.max(0, repayDebt.target_value - repayDebt.current_value)} € sur ${repayDebt.target_value} €`
            : undefined
        }
      >
        {repayDebt && (
          <form onSubmit={handleApplyRepayment} className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[10, 20, 36, 50, 100].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setRepayAmount(String(amt))}
                  className="min-h-[38px] rounded-full bg-fill-light px-3.5 text-[13px] font-semibold tabular-nums dark:bg-fill-dark"
                >
                  {amt} €
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  setRepayAmount(
                    String(Math.max(0, repayDebt.target_value - repayDebt.current_value))
                  )
                }
                className="min-h-[38px] rounded-full bg-success/15 px-3.5 text-[13px] font-semibold text-success"
              >
                Solder tout
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#8E8E93]">
                Montant remboursé (€)
              </label>
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={repayAmount}
                onChange={(e) => setRepayAmount(e.target.value)}
                placeholder="Ex : 50"
                className="min-h-[46px] w-full rounded-xl bg-bg-light px-3.5 text-[16px] font-semibold tabular-nums outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
              />
            </div>

            <button
              type="submit"
              disabled={!repayAmount.trim() || Number(repayAmount.replace(',', '.')) <= 0}
              className="min-h-[48px] w-full rounded-xl bg-accent px-4 text-[15px] font-semibold text-accent-fg disabled:opacity-40"
            >
              Déduire de la dette
            </button>
          </form>
        )}
      </ModalSheet>
    </div>
  );
}
