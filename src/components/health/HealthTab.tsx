import {
  ChevronDown,
  Copy,
  Footprints,
  HeartPulse,
  Moon,
  Pencil,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getApiConfig, type ThemeMode } from '../../services/config';
import type { PaletteDefinition } from '../../services/palettes';
import { saveHealthCheckin } from '../../services/syncEngine';
import type { HealthCheckin, Task, Workout } from '../../types';
import { addDays, formatDayShort, formatShortDate, getLastNDays, toDateKey } from '../../utils/date';
import { IOSSegmentedControl } from '../ios/IOSSegmentedControl';
import { ModalSheet } from '../layout/ModalSheet';

interface HealthTabProps {
  checkins: HealthCheckin[];
  tasks: Task[];
  workouts: Workout[];
  theme: ThemeMode;
  paletteDef: PaletteDefinition;
  onNotify?: (msg: string) => void;
}

type HealthChartMode = 'sleep' | 'steps' | 'correlation';

const SLEEP_GOAL = 7.5;
const STEPS_GOAL = 8000;
const STATUS_TAGS = ['Frais', 'En forme', 'Fatigué', 'Courbatures', 'Stress'];

function formatHoursMinutes(hours: number | null): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours) || hours <= 0) {
    return '—';
  }
  const totalMins = Math.round(hours * 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

export function HealthTab({
  checkins,
  tasks,
  workouts,
  theme,
  paletteDef,
  onNotify,
}: HealthTabProps) {
  const today = toDateKey();
  const [chartMode, setChartMode] = useState<HealthChartMode>('sleep');
  const [editOpen, setEditOpen] = useState(false);
  const [shortcutOpen, setShortcutOpen] = useState(false);
  const [sleepDraft, setSleepDraft] = useState('');
  const [stepsDraft, setStepsDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const checkinsByDate = useMemo(() => {
    const map = new Map<string, HealthCheckin>();
    for (const c of checkins) {
      if (c.date) map.set(c.date, c);
    }
    return map;
  }, [checkins]);

  const todayCheckin = checkinsByDate.get(today);

  useEffect(() => {
    setNotesDraft(todayCheckin?.notes ?? '');
  }, [todayCheckin?.notes]);

  const recentWorkoutsCount = useMemo(() => {
    const minDate = addDays(today, -2);
    return workouts.filter((w) => Boolean(w.finished_at) && w.date >= minDate && w.date <= today)
      .length;
  }, [workouts, today]);

  const recoveryBanner = useMemo(() => {
    const sleep = todayCheckin?.sleep_hours ?? null;
    const steps = todayCheckin?.steps ?? null;
    const energy = todayCheckin?.energy_score ?? null;

    if (sleep === null && steps === null && energy === null) {
      return {
        label: 'En attente de synchro',
        detail:
          recentWorkoutsCount > 0
            ? `${recentWorkoutsCount} séance${recentWorkoutsCount > 1 ? 's' : ''} sur 3 jours · Raccourci Apple Santé prêt.`
            : 'Renseigne ton ressenti ou connecte Raccourcis iOS.',
        badgeClass: 'bg-fill-light text-[#8E8E93] dark:bg-fill-dark',
      };
    }

    if ((sleep !== null && sleep < 6.25) || (energy !== null && energy <= 2)) {
      return {
        label: 'Récup légère',
        detail:
          recentWorkoutsCount >= 2
            ? `Nuit courte + ${recentWorkoutsCount} séances récentes · privilégie une séance modérée.`
            : 'Nuit courte ou fatigue · couche-toi tôt ce soir.',
        badgeClass: 'bg-[#FF9F0A]/18 text-[#FF9F0A]',
      };
    }

    if ((sleep !== null && sleep >= 7.5) || (energy !== null && energy >= 4)) {
      return {
        label: 'Bonne récup',
        detail:
          recentWorkoutsCount > 0
            ? `Feu vert · ${recentWorkoutsCount} séance${recentWorkoutsCount > 1 ? 's' : ''} récente${recentWorkoutsCount > 1 ? 's' : ''} bien digérée${recentWorkoutsCount > 1 ? 's' : ''}.`
            : 'Énergie optimale pour pousser aujourd’hui.',
        badgeClass: 'bg-success/18 text-success',
      };
    }

    return {
      label: 'Récup correcte',
      detail: 'Rythme stable · vise 7h30+ de sommeil et 8 000 pas.',
      badgeClass: 'bg-accent/18 text-accent',
    };
  }, [todayCheckin, recentWorkoutsCount]);

  const persistTodayPatch = async (patch: Partial<HealthCheckin>, toastMsg?: string) => {
    const base: HealthCheckin = todayCheckin ?? {
      id: `health-${today}`,
      date: today,
      sleep_hours: null,
      steps: null,
      status_tag: '',
      energy_score: null,
      notes: '',
      updated_at: new Date().toISOString(),
    };
    await saveHealthCheckin({
      ...base,
      ...patch,
      id: base.id || `health-${today}`,
      date: today,
    });
    if (toastMsg) onNotify?.(toastMsg);
  };

  const openEditModal = () => {
    setSleepDraft(
      todayCheckin?.sleep_hours !== null && todayCheckin?.sleep_hours !== undefined
        ? String(todayCheckin.sleep_hours)
        : ''
    );
    setStepsDraft(
      todayCheckin?.steps !== null && todayCheckin?.steps !== undefined
        ? String(todayCheckin.steps)
        : ''
    );
    setEditOpen(true);
  };

  const handleSaveMetrics = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const parsedSleep = sleepDraft.trim()
        ? Number(sleepDraft.replace(',', '.'))
        : null;
      const parsedSteps = stepsDraft.trim() ? parseInt(stepsDraft.trim(), 10) : null;
      await persistTodayPatch(
        {
          sleep_hours:
            parsedSleep !== null && Number.isFinite(parsedSleep) && parsedSleep >= 0
              ? Math.round(parsedSleep * 100) / 100
              : null,
          steps:
            parsedSteps !== null && Number.isFinite(parsedSteps) && parsedSteps >= 0
              ? parsedSteps
              : null,
        },
        'Mesures santé enregistrées.'
      );
      setEditOpen(false);
    } finally {
      setSaving(false);
    }
  };

  // 14-day series + 7-day averages
  const last14Days = useMemo(() => getLastNDays(14, today), [today]);

  const chartData = useMemo(() => {
    const taskStats = new Map<string, { done: number; total: number }>();
    for (const t of tasks) {
      if (!t.date || t.category === 'Idées' || t.status === 'inbox') continue;
      const cur = taskStats.get(t.date) ?? { done: 0, total: 0 };
      cur.total += 1;
      if (t.completed) cur.done += 1;
      taskStats.set(t.date, cur);
    }

    return last14Days.map((dateKey) => {
      const c = checkinsByDate.get(dateKey);
      const ts = taskStats.get(dateKey);
      const completionPct = ts && ts.total > 0 ? Math.round((ts.done / ts.total) * 100) : null;
      return {
        dateKey,
        day: `${formatDayShort(dateKey).label} ${dateKey.slice(8)}`,
        shortDay: dateKey.slice(8),
        fullDate: formatShortDate(dateKey),
        sleep_hours: c?.sleep_hours ?? 0,
        hasSleep: c?.sleep_hours !== null && c?.sleep_hours !== undefined,
        steps: c?.steps ?? 0,
        hasSteps: c?.steps !== null && c?.steps !== undefined,
        completionPct,
      };
    });
  }, [last14Days, checkinsByDate, tasks]);

  const { avgSleep7, avgSteps7 } = useMemo(() => {
    const last7 = getLastNDays(7, today);
    let sleepSum = 0;
    let sleepCount = 0;
    let stepsSum = 0;
    let stepsCount = 0;
    for (const dk of last7) {
      const c = checkinsByDate.get(dk);
      if (c?.sleep_hours !== null && c?.sleep_hours !== undefined && c.sleep_hours > 0) {
        sleepSum += c.sleep_hours;
        sleepCount++;
      }
      if (c?.steps !== null && c?.steps !== undefined && c.steps > 0) {
        stepsSum += c.steps;
        stepsCount++;
      }
    }
    return {
      avgSleep7: sleepCount > 0 ? sleepSum / sleepCount : null,
      avgSteps7: stepsCount > 0 ? Math.round(stepsSum / stepsCount) : null,
    };
  }, [today, checkinsByDate]);

  const sleepPct = Math.min(
    100,
    Math.round(((todayCheckin?.sleep_hours ?? 0) / SLEEP_GOAL) * 100)
  );
  const stepsPct = Math.min(
    100,
    Math.round(((todayCheckin?.steps ?? 0) / STEPS_GOAL) * 100)
  );

  const accentHex = theme === 'dark' ? paletteDef.accentDark : paletteDef.accentLight;
  const successHex = theme === 'dark' ? paletteDef.successDark : paletteDef.successLight;
  const tooltipBg = theme === 'dark' ? '#2C2C2E' : '#FFFFFF';
  const tooltipBorder = theme === 'dark' ? '#38383A' : '#E5E7EB';
  const tooltipText = theme === 'dark' ? '#FFFFFF' : '#0F172A';

  const cfg = getApiConfig();
  const samplePayload = JSON.stringify(
    {
      token: cfg.token || 'TON_API_TOKEN',
      action: 'log_health',
      sleep_hours: 7.5,
      steps: 8400,
    },
    null,
    2
  );

  return (
    <div className="space-y-4 pb-6">
      {/* iOS Large Title */}
      <div className="pt-1">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
          Apple Santé & Récupération
        </p>
        <h2 className="text-[34px] font-bold leading-tight tracking-[-0.02em]">
          Santé
        </h2>
      </div>

      {/* Hero Recovery Card */}
      <section className="ios-group p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${recoveryBanner.badgeClass}`}
            >
              <HeartPulse className="h-3.5 w-3.5" />
              <span>{recoveryBanner.label}</span>
            </span>
            <p className="mt-1.5 text-[12.5px] leading-snug text-[#8E8E93]">
              {recoveryBanner.detail}
            </p>
          </div>
          <button
            type="button"
            onClick={openEditModal}
            aria-label="Saisir sommeil et pas"
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full bg-accent/15 px-3 text-[12px] font-semibold text-accent active:opacity-65"
          >
            <Pencil className="h-3 w-3" />
            <span>Saisir</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {/* Sommeil */}
          <button
            type="button"
            onClick={openEditModal}
            className="rounded-2xl bg-bg-light p-3 text-left transition active:scale-[0.98] dark:bg-fill-dark"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#5E5CE6]">
                <Moon className="h-3.5 w-3.5" />
                <span>Sommeil</span>
              </span>
              <span className="text-[11px] text-[#8E8E93] tabular-nums">/ 7h30</span>
            </div>
            <p className="font-rounded mt-1.5 text-[24px] font-bold leading-none tabular-nums">
              {formatHoursMinutes(todayCheckin?.sleep_hours ?? null)}
            </p>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-[#5E5CE6] transition-all duration-300"
                style={{ width: `${sleepPct}%` }}
              />
            </div>
          </button>

          {/* Pas */}
          <button
            type="button"
            onClick={openEditModal}
            className="rounded-2xl bg-bg-light p-3 text-left transition active:scale-[0.98] dark:bg-fill-dark"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-success">
                <Footprints className="h-3.5 w-3.5" />
                <span>Pas</span>
              </span>
              <span className="text-[11px] text-[#8E8E93] tabular-nums">/ 8k</span>
            </div>
            <p className="font-rounded mt-1.5 text-[24px] font-bold leading-none tabular-nums">
              {todayCheckin?.steps !== null && todayCheckin?.steps !== undefined
                ? todayCheckin.steps.toLocaleString('fr-FR')
                : '—'}
            </p>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-success transition-all duration-300"
                style={{ width: `${stepsPct}%` }}
              />
            </div>
          </button>
        </div>
      </section>

      {/* 1-Tap Daily Check-in */}
      <section className="ios-group p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-semibold tracking-tight">Ressenti du jour</h3>
          <span className="text-[11.5px] text-[#8E8E93]">Énergie (1 à 5)</span>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((score) => {
            const active = todayCheckin?.energy_score === score;
            return (
              <button
                key={score}
                type="button"
                onClick={() =>
                  void persistTodayPatch(
                    { energy_score: active ? null : score },
                    active ? undefined : `Énergie ${score}/5 enregistrée.`
                  )
                }
                className={`font-rounded flex min-h-[44px] items-center justify-center rounded-xl text-[15px] font-bold transition active:scale-95 ${
                  active
                    ? 'bg-accent text-accent-fg shadow-sm'
                    : 'bg-bg-light text-slate-700 dark:bg-fill-dark dark:text-white/80'
                }`}
              >
                {score}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TAGS.map((tag) => {
            const active = todayCheckin?.status_tag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() =>
                  void persistTodayPatch({ status_tag: active ? '' : tag })
                }
                className={`min-h-[34px] shrink-0 rounded-full px-3 text-[12px] font-semibold transition active:scale-95 ${
                  active
                    ? 'bg-success/20 text-success ring-1 ring-success/40'
                    : 'bg-bg-light text-[#8E8E93] dark:bg-fill-dark'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            onBlur={() => {
              if (notesDraft !== (todayCheckin?.notes ?? '')) {
                void persistTodayPatch({ notes: notesDraft.trim() });
              }
            }}
            placeholder="Note rapide (sommeil, courbatures…)"
            aria-label="Note santé du jour"
            className="min-h-[40px] flex-1 rounded-xl bg-bg-light px-3 text-[13.5px] outline-none placeholder:text-[#8E8E93] focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
          />
        </div>
      </section>

      {/* Single 14-day Trend Chart */}
      <section className="ios-group p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-semibold tracking-tight">Tendance 14 jours</h3>
            <p className="text-[12px] text-[#8E8E93] tabular-nums">
              {chartMode === 'sleep'
                ? avgSleep7 !== null
                  ? `Moyenne 7j : ${formatHoursMinutes(avgSleep7)} / nuit`
                  : 'Objectif : 7h30 / nuit'
                : chartMode === 'steps'
                  ? avgSteps7 !== null
                    ? `Moyenne 7j : ${avgSteps7.toLocaleString('fr-FR')} pas/j`
                    : 'Objectif : 8 000 pas / jour'
                  : 'Sommeil (barres) vs Tâches accomplies (%)'}
            </p>
          </div>
          {chartMode === 'correlation' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
              <Sparkles className="h-3 w-3" />
              <span>Impact</span>
            </span>
          )}
        </div>

        <IOSSegmentedControl<HealthChartMode>
          value={chartMode}
          onChange={setChartMode}
          options={[
            { id: 'sleep', label: 'Sommeil' },
            { id: 'steps', label: 'Pas' },
            { id: 'correlation', label: 'Corrélation' },
          ]}
        />

        <div className="h-48 w-full pt-1">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'correlation' ? (
              <ComposedChart
                data={chartData}
                margin={{ top: 8, right: 2, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={theme === 'dark' ? '#2C2C2E' : '#E5E7EB'}
                />
                <XAxis
                  dataKey="shortDay"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10.5, fill: '#8E8E93' }}
                />
                <YAxis
                  yAxisId="sleep"
                  domain={[0, 10]}
                  tickLine={false}
                  axisLine={false}
                  width={26}
                  tick={{ fontSize: 10.5, fill: '#8E8E93' }}
                  tickFormatter={(v) => `${v}h`}
                />
                <YAxis
                  yAxisId="pct"
                  orientation="right"
                  domain={[0, 100]}
                  tickLine={false}
                  axisLine={false}
                  width={38}
                  tick={{ fontSize: 10.5, fill: '#8E8E93' }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    border: `1px solid ${tooltipBorder}`,
                    borderRadius: 12,
                    fontSize: 12,
                    color: tooltipText,
                  }}
                  labelFormatter={(_, payload) =>
                    (payload?.[0]?.payload as { fullDate?: string })?.fullDate ?? ''
                  }
                  formatter={(value: unknown, name: string) => {
                    if (name === 'sleep_hours') {
                      return [formatHoursMinutes(Number(value) || 0), 'Sommeil'];
                    }
                    return [value === null ? '—' : `${value}%`, 'Tâches'];
                  }}
                />
                <Bar
                  yAxisId="sleep"
                  dataKey="sleep_hours"
                  fill="#5E5CE6"
                  fillOpacity={0.7}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={14}
                />
                <Line
                  yAxisId="pct"
                  type="monotone"
                  dataKey="completionPct"
                  stroke={successHex}
                  strokeWidth={2.2}
                  connectNulls
                  dot={{ r: 3, fill: successHex, strokeWidth: 0 }}
                />
              </ComposedChart>
            ) : (
              <BarChart
                data={chartData}
                margin={{ top: 8, right: -12, left: 2, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={theme === 'dark' ? '#2C2C2E' : '#E5E7EB'}
                />
                <XAxis
                  dataKey="shortDay"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10.5, fill: '#8E8E93' }}
                />
                <YAxis
                  orientation="right"
                  domain={chartMode === 'sleep' ? [0, 10] : [0, 'auto']}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                  tick={{ fontSize: 10.5, fill: '#8E8E93' }}
                  tickFormatter={(v) =>
                    chartMode === 'sleep'
                      ? `${v}h`
                      : Number(v) >= 1000
                        ? `${Math.round(Number(v) / 100) / 10}k`
                        : String(v)
                  }
                />
                <Tooltip
                  cursor={{ fill: 'rgba(142, 142, 147, 0.12)' }}
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    border: `1px solid ${tooltipBorder}`,
                    borderRadius: 12,
                    fontSize: 12,
                    color: tooltipText,
                  }}
                  labelFormatter={(_, payload) =>
                    (payload?.[0]?.payload as { fullDate?: string })?.fullDate ?? ''
                  }
                  formatter={(value: unknown) =>
                    chartMode === 'sleep'
                      ? [formatHoursMinutes(Number(value) || 0), 'Sommeil']
                      : [(Number(value) || 0).toLocaleString('fr-FR'), 'Pas']
                  }
                />
                <ReferenceLine
                  y={chartMode === 'sleep' ? SLEEP_GOAL : STEPS_GOAL}
                  stroke={successHex}
                  strokeDasharray="4 4"
                  strokeOpacity={0.75}
                />
                <Bar
                  dataKey={chartMode === 'sleep' ? 'sleep_hours' : 'steps'}
                  fill={chartMode === 'sleep' ? '#5E5CE6' : accentHex}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={18}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </section>

      {/* Discreet Collapsible Apple Shortcuts Setup Card */}
      <section className="ios-group overflow-hidden">
        <button
          type="button"
          onClick={() => setShortcutOpen((v) => !v)}
          aria-expanded={shortcutOpen}
          className="flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition active:bg-black/5 dark:active:bg-white/5"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-fill-light text-accent dark:bg-fill-dark">
              <Smartphone className="h-4 w-4" />
            </span>
            <span className="text-[14px] font-medium truncate">
              Connexion Apple Santé (Raccourcis iOS)
            </span>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#8E8E93] transition-transform duration-200 ${
              shortcutOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {shortcutOpen && (
          <div className="space-y-2.5 border-t border-black/5 px-4 py-3 text-[12.5px] leading-relaxed text-[#8E8E93] dark:border-white/10">
            <p>
              Synchronise automatiquement ton iPhone sans Apple Watch via deux automatisations{' '}
              <strong className="text-slate-700 dark:text-white">Raccourcis</strong> (Exécuter
              immédiatement) :
            </p>
            <ul className="list-disc space-y-1 pl-4">
              <li>
                <strong className="text-slate-700 dark:text-white">08h15 :</strong> Sommeil de la
                nuit (« Endormi ») envoyé avant ton brief de 8h30.
              </li>
              <li>
                <strong className="text-slate-700 dark:text-white">22h30 :</strong> Nombre de pas du
                jour envoyé dans Google Sheets.
              </li>
            </ul>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide">
                Corps POST JSON :
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(samplePayload);
                  onNotify?.('JSON copié.');
                }}
                className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent active:opacity-70"
              >
                <Copy className="h-3 w-3" />
                <span>Copier JSON</span>
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-bg-light p-2.5 text-[11px] text-slate-700 dark:bg-fill-dark dark:text-white/80">
              {samplePayload}
            </pre>
          </div>
        )}
      </section>

      {/* Manual Sleep & Steps Modal */}
      <ModalSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Mesures du jour"
        subtitle={`Santé · ${formatShortDate(today)}`}
      >
        <form onSubmit={(e) => void handleSaveMetrics(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#8E8E93]">
              Sommeil (heures, ex: 7.5 pour 7h30)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={sleepDraft}
              onChange={(e) => setSleepDraft(e.target.value)}
              placeholder="ex: 7.5"
              className="min-h-[46px] w-full rounded-xl bg-bg-light px-3.5 text-[16px] tabular-nums outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#8E8E93]">
              Nombre de pas aujourd’hui
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={stepsDraft}
              onChange={(e) => setStepsDraft(e.target.value)}
              placeholder="ex: 8500"
              className="min-h-[46px] w-full rounded-xl bg-bg-light px-3.5 text-[16px] tabular-nums outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] w-full rounded-xl bg-accent text-[15px] font-semibold text-accent-fg active:opacity-80 disabled:opacity-40"
          >
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}
