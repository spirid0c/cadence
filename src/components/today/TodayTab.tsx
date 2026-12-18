import {
  ArrowUp,
  Calendar,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Clock,
  GraduationCap,
  Inbox,
  Lightbulb,
  List,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type TouchEvent,
} from 'react';
import { deleteTask, saveTask, toggleTask } from '../../services/syncEngine';
import type { Goal, ScheduleEvent, Task, TaskCategory, TaskPriority } from '../../types';
import {
  addDays,
  formatDayFull,
  getWeekDays,
  getWeekStartMonday,
  parseTimeBlockMinutes,
  toDateKey,
} from '../../utils/date';
import { generateId } from '../../utils/id';
import {
  computeFreeSlots,
  parseTimeBlockInterval,
  type TimeInterval,
} from '../../utils/taskRollover';
import { IOSSegmentedControl } from '../ios/IOSSegmentedControl';
import { IOSSpinner } from '../ios/IOSSpinner';
import { ModalSheet } from '../layout/ModalSheet';
import { DayScheduleView } from './DayScheduleView';
import { ScheduleEventRow } from './ScheduleEventRow';
import { TaskFormModal } from './TaskFormModal';
import { TaskItem } from './TaskItem';
import { WeekStrip } from './WeekStrip';

interface TodayTabProps {
  tasks: Task[];
  goals: Goal[];
  scheduleEvents?: ScheduleEvent[];
  externalCreateSignal?: number;
  onSyncNow: () => Promise<void>;
  onNotify?: (msg: string) => void;
}

type TodaySubView = 'today' | 'inbox' | 'ideas';
type DayViewMode = 'list' | 'schedule';
type StatusFilter = 'all' | 'todo' | 'done';
type InboxGroupBy = 'priority' | 'category';
const VIEW_MODE_KEY = 'cadence_today_view_mode';

const CATEGORY_FILTERS: Array<'Toutes' | TaskCategory> = [
  'Toutes',
  'Études',
  'Carrière',
  'Admin & Finances',
  'Perso',
  'Sport',
];

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'Priorité haute',
  medium: 'Priorité moyenne',
  low: 'Priorité basse',
};

const CATEGORY_ORDER: TaskCategory[] = [
  'Études',
  'Carrière',
  'Admin & Finances',
  'Perso',
  'Sport',
];

function sortTasks(list: Task[]): Task[] {
  return [...list].sort((a, b) => {
    const timeDiff =
      parseTimeBlockMinutes(a.time_block) - parseTimeBlockMinutes(b.time_block);
    if (timeDiff !== 0) return timeDiff;
    const prioDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (prioDiff !== 0) return prioDiff;
    return a.created_at.localeCompare(b.created_at);
  });
}

function getCurrentMinutesAndLabel(): { mins: number; label: string } {
  const now = new Date();
  const h = now.getHours();
  const m = now.getMinutes();
  return {
    mins: h * 60 + m,
    label: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
  };
}

export function TodayTab({
  tasks,
  goals,
  scheduleEvents = [],
  externalCreateSignal = 0,
  onSyncNow,
  onNotify,
}: TodayTabProps) {
  const [subView, setSubView] = useState<TodaySubView>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey());
  const [weekView, setWeekView] = useState(false);
  const [dayViewMode, setDayViewMode] = useState<DayViewMode>(() => {
    try {
      return localStorage.getItem(VIEW_MODE_KEY) === 'schedule' ? 'schedule' : 'list';
    } catch {
      return 'list';
    }
  });
  const [showClasses, setShowClasses] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [completedOpen, setCompletedOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'Toutes' | TaskCategory>('Toutes');
  const [inboxGroupBy, setInboxGroupBy] = useState<InboxGroupBy>('priority');
  const [quickTitle, setQuickTitle] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [createDefaults, setCreateDefaults] = useState<{ date: string; timeBlock: string }>({
    date: '',
    timeBlock: '',
  });
  const [schedulingTask, setSchedulingTask] = useState<Task | null>(null);
  const [customScheduleDate, setCustomScheduleDate] = useState(() => toDateKey());
  const [nowInfo, setNowInfo] = useState(() => getCurrentMinutesAndLabel());
  const [pullDist, setPullDist] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullStartY = useRef<number | null>(null);

  const setAndPersistDayViewMode = (mode: DayViewMode) => {
    setDayViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {
      // Ignore storage write error
    }
  };

  useEffect(() => {
    if (externalCreateSignal > 0) {
      setEditingTask(null);
      setCreateDefaults({ date: '', timeBlock: '' });
      setModalOpen(true);
    }
  }, [externalCreateSignal]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowInfo(getCurrentMinutesAndLabel());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const goalsById = useMemo(() => {
    const map = new Map<string, Goal>();
    for (const g of goals) map.set(g.id, g);
    return map;
  }, [goals]);

  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedDate]);

  // Split tasks cleanly: Idées vs Inbox (unscheduled) vs Scheduled
  const ideas = useMemo(
    () => tasks.filter((t) => t.category === 'Idées' && !t.completed),
    [tasks]
  );

  const inboxTasks = useMemo(
    () =>
      sortTasks(
        tasks.filter(
          (t) =>
            t.category !== 'Idées' &&
            !t.completed &&
            (!t.date || t.date.trim() === '' || t.status === 'inbox')
        )
      ),
    [tasks]
  );

  const scheduledTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.category !== 'Idées' &&
          Boolean(t.date && t.date.trim() !== '') &&
          t.status !== 'inbox'
      ),
    [tasks]
  );

  const scopeTasks = useMemo(() => {
    if (weekView) {
      const set = new Set(weekDays);
      return scheduledTasks.filter((t) => set.has(t.date));
    }
    return scheduledTasks.filter((t) => t.date === selectedDate);
  }, [scheduledTasks, weekView, weekDays, selectedDate]);

  const totalCount = scopeTasks.length;
  const doneCount = scopeTasks.filter((t) => t.completed).length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const allComplete = totalCount > 0 && doneCount === totalCount;
  const hasActiveFilter = statusFilter !== 'all' || categoryFilter !== 'Toutes';

  const filteredTasks = useMemo(() => {
    return sortTasks(
      scopeTasks.filter((t) => {
        if (statusFilter === 'todo' && t.completed) return false;
        if (statusFilter === 'done' && !t.completed) return false;
        if (categoryFilter !== 'Toutes' && t.category !== categoryFilter) return false;
        return true;
      })
    );
  }, [scopeTasks, statusFilter, categoryFilter]);

  const singleDayGroups = useMemo(() => {
    if (weekView) return { timed: [] as Task[], untimed: [] as Task[], completed: [] as Task[] };
    const active =
      statusFilter === 'all'
        ? filteredTasks.filter((t) => !t.completed)
        : statusFilter === 'todo'
          ? filteredTasks
          : [];
    const completed =
      statusFilter === 'all'
        ? filteredTasks.filter((t) => t.completed)
        : statusFilter === 'done'
          ? filteredTasks
          : [];

    const timed = active.filter((t) => parseTimeBlockMinutes(t.time_block) < 9999);
    const untimed = active.filter((t) => parseTimeBlockMinutes(t.time_block) >= 9999);

    return { timed, untimed, completed };
  }, [weekView, statusFilter, filteredTasks]);

  const dayClasses = useMemo(() => {
    if (weekView) return [] as ScheduleEvent[];
    return [...scheduleEvents]
      .filter((ev) => ev.date === selectedDate)
      .sort((a, b) => a.start.localeCompare(b.start));
  }, [scheduleEvents, selectedDate, weekView]);

  const timelineItems = useMemo(() => {
    const items: Array<
      | { kind: 'task'; task: Task; minutes: number }
      | { kind: 'class'; event: ScheduleEvent; minutes: number }
    > = singleDayGroups.timed.map((task) => ({
      kind: 'task',
      task,
      minutes: parseTimeBlockMinutes(task.time_block),
    }));

    if (showClasses && statusFilter !== 'done') {
      for (const event of dayClasses) {
        items.push({
          kind: 'class',
          event,
          minutes: parseTimeBlockMinutes(event.start),
        });
      }
    }

    return items.sort((a, b) => {
      if (a.minutes !== b.minutes) return a.minutes - b.minutes;
      if (a.kind !== b.kind) return a.kind === 'class' ? -1 : 1;
      return 0;
    });
  }, [singleDayGroups.timed, dayClasses, showClasses, statusFilter]);

  const freeSlots = useMemo(() => {
    if (weekView || dayClasses.length === 0) return [];
    const occupied: TimeInterval[] = [];
    for (const ev of dayClasses) {
      if (ev.cancelled) continue;
      const iv = parseTimeBlockInterval(ev.time_block);
      if (iv) occupied.push({ start: iv.start, end: iv.end });
    }
    for (const t of scopeTasks) {
      if (t.completed) continue;
      const iv = parseTimeBlockInterval(t.time_block);
      if (iv) occupied.push({ start: iv.start, end: iv.end });
    }
    return computeFreeSlots(occupied, 45);
  }, [weekView, dayClasses, scopeTasks]);

  const groupedByDay = useMemo(() => {
    if (!weekView) return null;
    type WeekEntry =
      | { kind: 'task'; task: Task; minutes: number }
      | { kind: 'class'; event: ScheduleEvent; minutes: number };
    const map = new Map<string, WeekEntry[]>();
    for (const d of weekDays) map.set(d, []);
    for (const t of filteredTasks) {
      const list = map.get(t.date);
      if (list) list.push({ kind: 'task', task: t, minutes: parseTimeBlockMinutes(t.time_block) });
    }
    if (showClasses && statusFilter !== 'done') {
      for (const ev of scheduleEvents) {
        const list = map.get(ev.date);
        if (list) list.push({ kind: 'class', event: ev, minutes: parseTimeBlockMinutes(ev.start) });
      }
    }
    return weekDays
      .map((dateKey) => ({
        dateKey,
        entries: (map.get(dateKey) ?? []).sort((a, b) => a.minutes - b.minutes),
      }))
      .filter((group) => group.entries.length > 0);
  }, [weekView, weekDays, filteredTasks, scheduleEvents, showClasses, statusFilter]);

  const groupedInbox = useMemo(() => {
    if (inboxGroupBy === 'priority') {
      const order: TaskPriority[] = ['high', 'medium', 'low'];
      return order
        .map((prio) => ({
          key: prio,
          label: PRIORITY_LABELS[prio],
          items: inboxTasks.filter((t) => t.priority === prio),
        }))
        .filter((g) => g.items.length > 0);
    }
    return CATEGORY_ORDER.map((cat) => ({
      key: cat,
      label: cat,
      items: inboxTasks.filter((t) => t.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [inboxTasks, inboxGroupBy]);

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    const clean = quickTitle.trim();
    if (!clean) return;
    const nowIso = new Date().toISOString();

    if (subView === 'ideas') {
      await saveTask({
        id: generateId(),
        title: clean,
        date: '',
        time_block: '',
        priority: 'low',
        category: 'Idées',
        status: 'inbox',
        completed: false,
        created_at: nowIso,
        updated_at: nowIso,
      });
      setQuickTitle('');
      onNotify?.('Idée ajoutée.');
      return;
    }

    if (subView === 'inbox') {
      await saveTask({
        id: generateId(),
        title: clean,
        date: '',
        time_block: '',
        priority: 'medium',
        category: 'Perso',
        status: 'inbox',
        completed: false,
        created_at: nowIso,
        updated_at: nowIso,
      });
      setQuickTitle('');
      onNotify?.('Ajouté à À planifier.');
      return;
    }

    const cat: TaskCategory =
      categoryFilter !== 'Toutes' ? categoryFilter : 'Perso';
    await saveTask({
      id: generateId(),
      title: clean,
      date: selectedDate,
      time_block: '',
      priority: 'medium',
      category: cat,
      status: 'scheduled',
      completed: false,
      created_at: nowIso,
      updated_at: nowIso,
    });
    setQuickTitle('');
  };

  const openCreate = () => {
    setEditingTask(null);
    setCreateDefaults({ date: '', timeBlock: '' });
    setModalOpen(true);
  };

  const openCreateInSlot = (dateKey: string, timeBlock: string) => {
    setEditingTask(null);
    setCreateDefaults({ date: dateKey, timeBlock });
    setModalOpen(true);
  };

  const openEdit = (task: Task) => {
    setEditingTask(task);
    setCreateDefaults({ date: '', timeBlock: '' });
    setModalOpen(true);
  };

  const openQuickSchedule = (task: Task) => {
    setSchedulingTask(task);
    setCustomScheduleDate(toDateKey());
  };

  const applyScheduleDate = async (dateKey: string) => {
    if (!schedulingTask || !dateKey) return;
    await saveTask({
      ...schedulingTask,
      date: dateKey,
      status: 'scheduled',
    });
    setSchedulingTask(null);
    onNotify?.(`Planifié pour le ${formatDayFull(dateKey)}.`);
  };

  const handlePlanIdeaToday = async (idea: Task) => {
    await saveTask({
      ...idea,
      date: toDateKey(),
      category: 'Perso',
      priority: 'low',
      status: 'scheduled',
    });
    onNotify?.('Planifié pour aujourd’hui.');
  };

  const isTodaySelected = !weekView && selectedDate === toDateKey();
  const nowInsertIndex = useMemo(() => {
    if (!isTodaySelected || timelineItems.length === 0) return -1;
    const idx = timelineItems.findIndex((item) => item.minutes > nowInfo.mins);
    return idx === -1 ? timelineItems.length : idx;
  }, [isTodaySelected, timelineItems, nowInfo.mins]);

  const handlePullStart = (e: TouchEvent<HTMLDivElement>) => {
    if (window.scrollY <= 0 && !refreshing) {
      pullStartY.current = e.touches[0]?.clientY ?? null;
    }
  };

  const handlePullMove = (e: TouchEvent<HTMLDivElement>) => {
    if (pullStartY.current === null || refreshing) return;
    const dy = (e.touches[0]?.clientY ?? 0) - pullStartY.current;
    if (dy > 0 && window.scrollY <= 0) {
      setPullDist(Math.min(72, dy * 0.45));
    }
  };

  const handlePullEnd = async () => {
    if (pullStartY.current === null) return;
    pullStartY.current = null;
    if (pullDist >= 48 && !refreshing) {
      setRefreshing(true);
      setPullDist(0);
      try {
        await onSyncNow();
      } finally {
        setRefreshing(false);
      }
    } else {
      setPullDist(0);
    }
  };

  const radius = 13;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference - (pct / 100) * circumference;

  const todayKey = toDateKey();
  const tomorrowKey = addDays(todayKey, 1);
  const nextMondayKey = addDays(getWeekStartMonday(todayKey), 7);

  const renderNowLine = () => (
    <div key="now-line" className="flex items-center gap-2 px-3 py-1.5">
      <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF453A]" />
      <div className="h-[1px] flex-1 bg-[#FF453A]/75" />
      <span className="text-[11px] font-semibold text-[#FF453A] tabular-nums">
        {nowInfo.label}
      </span>
    </div>
  );

  const headerEyebrow =
    subView === 'inbox'
      ? 'Boîte de réception'
      : subView === 'ideas'
        ? "Si tu t'ennuies"
        : weekView
          ? 'Vue hebdomadaire'
          : formatDayFull(selectedDate);

  const headerTitle =
    subView === 'inbox'
      ? 'À planifier'
      : subView === 'ideas'
        ? 'Boîte à idées'
        : weekView
          ? 'Cette semaine'
          : selectedDate === todayKey
            ? "Aujourd'hui"
            : formatDayFull(selectedDate).split(' ')[0];

  return (
    <div
      onTouchStart={handlePullStart}
      onTouchMove={handlePullMove}
      onTouchEnd={() => void handlePullEnd()}
      className="space-y-3.5 pb-6"
    >
      {/* Pull-to-refresh indicator */}
      {(pullDist > 12 || refreshing) && (
        <div
          className="flex items-center justify-center transition-all"
          style={{ height: refreshing ? 32 : pullDist }}
        >
          <IOSSpinner size={20} className="text-[#8E8E93]" />
        </div>
      )}

      {/* iOS Large Title Header */}
      <div className="flex items-end justify-between gap-3 pt-1">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
            {headerEyebrow}
          </p>
          <h2 className="text-[34px] font-bold leading-tight tracking-[-0.02em]">
            {headerTitle}
          </h2>
        </div>

        {subView === 'today' && (
          <div className="flex items-center gap-2 pb-1">
            {selectedDate !== todayKey && !weekView && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayKey)}
                className="min-h-[32px] rounded-full bg-accent/15 px-3 text-[12px] font-semibold text-accent active:opacity-60"
              >
                Aujourd’hui
              </button>
            )}
            <div className="flex items-center gap-2">
              <div className="text-right tabular-nums">
                <p className="font-rounded text-[15px] font-bold leading-none">
                  {doneCount}/{totalCount}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-[#8E8E93]">{pct}%</p>
              </div>
              <svg
                width="34"
                height="34"
                viewBox="0 0 34 34"
                className="-rotate-90 shrink-0"
                aria-hidden="true"
              >
                <circle
                  cx="17"
                  cy="17"
                  r={radius}
                  fill="none"
                  strokeWidth="3.2"
                  className="stroke-fill-light dark:stroke-fill-dark"
                />
                <circle
                  cx="17"
                  cy="17"
                  r={radius}
                  fill="none"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                  className={`transition-all duration-300 ${
                    allComplete ? 'stroke-success' : 'stroke-accent'
                  }`}
                />
              </svg>
            </div>
          </div>
        )}
      </div>

      {/* Sub-view switcher: Aujourd'hui | À planifier (N) | Idées (N) */}
      <IOSSegmentedControl<TodaySubView>
        value={subView}
        onChange={(next) => {
          setSubView(next);
          setQuickTitle('');
        }}
        options={[
          { id: 'today', label: "Aujourd'hui" },
          {
            id: 'inbox',
            label: inboxTasks.length > 0 ? `À planifier (${inboxTasks.length})` : 'À planifier',
          },
          {
            id: 'ideas',
            label: ideas.length > 0 ? `Idées (${ideas.length})` : 'Idées',
          },
        ]}
      />

      {/* VIEW 1: AUJOURD'HUI */}
      {subView === 'today' && (
        <>
          <WeekStrip
            selectedDate={selectedDate}
            weekView={weekView}
            tasks={scheduledTasks}
            onSelectDate={setSelectedDate}
            onToggleWeekView={setWeekView}
          />

          <div className="flex items-center gap-1.5">
            <form
              onSubmit={handleQuickAdd}
              className="flex min-h-[42px] min-w-0 flex-1 items-center gap-1.5 rounded-[12px] bg-[#E5E5EA]/75 pl-3.5 pr-1.5 dark:bg-card-dark"
            >
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Nouveau rappel pour ce jour…"
                aria-label="Ajout rapide d’une tâche"
                className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#8E8E93]"
              />
              {quickTitle.trim() && (
                <button
                  type="submit"
                  aria-label="Valider l’ajout rapide"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg transition active:scale-90"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </form>

            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-label="Afficher les filtres"
              aria-expanded={filtersOpen}
              className={`relative flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[12px] bg-[#E5E5EA]/75 transition active:opacity-60 dark:bg-card-dark ${
                filtersOpen || hasActiveFilter ? 'text-accent' : 'text-[#8E8E93]'
              }`}
            >
              <SlidersHorizontal className="h-[18px] w-[18px]" />
              {hasActiveFilter && (
                <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-accent" />
              )}
            </button>
          </div>

          {filtersOpen && (
            <div className="animate-fade-in ios-group space-y-2.5 p-3">
              <IOSSegmentedControl
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { id: 'all', label: 'Toutes' },
                  { id: 'todo', label: 'À faire' },
                  { id: 'done', label: 'Terminées' },
                ]}
              />

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {CATEGORY_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`min-h-[34px] shrink-0 rounded-full px-3.5 text-[12.5px] font-semibold transition active:opacity-70 ${
                      categoryFilter === cat
                        ? 'bg-accent text-accent-fg'
                        : 'bg-fill-light text-slate-600 dark:bg-fill-dark dark:text-white/75'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!weekView && (
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-[10px] bg-[#E5E5EA]/75 p-0.5 dark:bg-card-dark">
                <button
                  type="button"
                  onClick={() => setAndPersistDayViewMode('list')}
                  aria-pressed={dayViewMode === 'list'}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-semibold transition ${
                    dayViewMode === 'list'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-fill-dark dark:text-white'
                      : 'text-[#8E8E93] active:opacity-70'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  <span>Liste</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAndPersistDayViewMode('schedule')}
                  aria-pressed={dayViewMode === 'schedule'}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-semibold transition ${
                    dayViewMode === 'schedule'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-fill-dark dark:text-white'
                      : 'text-[#8E8E93] active:opacity-70'
                  }`}
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  <span>Planning</span>
                </button>
              </div>

              {dayClasses.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowClasses((v) => !v)}
                  className={`inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 text-[11.5px] font-semibold transition active:opacity-70 ${
                    showClasses
                      ? 'bg-[#5E81F4]/18 text-[#5E81F4]'
                      : 'bg-fill-light text-[#8E8E93] dark:bg-fill-dark'
                  }`}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>
                    {showClasses ? `Cours (${dayClasses.length})` : `Afficher cours (${dayClasses.length})`}
                  </span>
                </button>
              )}
            </div>
          )}

          {!weekView && dayViewMode === 'schedule' ? (
            <DayScheduleView
              selectedDate={selectedDate}
              isToday={isTodaySelected}
              nowMinutes={nowInfo.mins}
              nowLabel={nowInfo.label}
              timedTasks={singleDayGroups.timed}
              untimedTasks={singleDayGroups.untimed}
              completedTasks={singleDayGroups.completed}
              classes={dayClasses}
              showClasses={showClasses}
              goalsById={goalsById}
              onToggleTask={(t) => void toggleTask(t)}
              onDeleteTask={(id) => void deleteTask(id)}
              onEditTask={openEdit}
              onCreateInSlot={openCreateInSlot}
            />
          ) : filteredTasks.length === 0 &&
          (weekView ? !groupedByDay || groupedByDay.length === 0 : timelineItems.length === 0) ? (
            <div className="ios-group px-5 py-8 text-center">
              <p className="text-[15px] font-medium text-slate-700 dark:text-white/90">
                {totalCount === 0
                  ? 'Aucun rappel planifié pour ce jour.'
                  : 'Aucun élément ne correspond aux filtres.'}
              </p>
              <button
                type="button"
                onClick={openCreate}
                className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 text-[15px] font-medium text-accent active:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>Nouveau rappel</span>
              </button>
            </div>
          ) : weekView && groupedByDay ? (
            <div className="space-y-4">
              {groupedByDay.map(({ dateKey, entries }) => (
                <div key={dateKey} className="space-y-1.5">
                  <h3 className="px-4 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                    {formatDayFull(dateKey)}
                  </h3>
                  <div className="ios-group">
                    {entries.map((entry, idx) => (
                      <div key={entry.kind === 'task' ? entry.task.id : entry.event.id}>
                        {idx > 0 && <div className="ios-hairline ml-[52px]" />}
                        {entry.kind === 'class' ? (
                          <ScheduleEventRow event={entry.event} />
                        ) : (
                          <TaskItem
                            task={entry.task}
                            goal={entry.task.goal_id ? goalsById.get(entry.task.goal_id) : undefined}
                            onToggle={(t) => void toggleTask(t)}
                            onDelete={(id) => void deleteTask(id)}
                            onEdit={openEdit}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {freeSlots.length > 0 && showClasses && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-4">
                    <p className="inline-flex items-center gap-1 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                      <Clock className="h-3.5 w-3.5 text-success" />
                      <span>Trous disponibles</span>
                    </p>
                    <span className="text-[11px] text-[#8E8E93]">Toucher pour planifier</span>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-0.5 pb-0.5">
                    {freeSlots.map((slot) => (
                      <button
                        key={`${slot.start}-${slot.end}`}
                        type="button"
                        onClick={() => openCreateInSlot(selectedDate, slot.suggestedTimeBlock)}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-success/12 px-3.5 text-[12.5px] font-semibold text-success ring-1 ring-success/25 transition active:scale-95"
                      >
                        <span className="tabular-nums">{slot.rangeLabel}</span>
                        <span className="text-[11px] opacity-80">({slot.durationLabel})</span>
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(timelineItems.length > 0 || dayClasses.length > 0) && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-4">
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                      Programme
                    </p>
                    {dayClasses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowClasses((v) => !v)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition active:opacity-70 ${
                          showClasses
                            ? 'bg-[#5E81F4]/18 text-[#5E81F4]'
                            : 'bg-fill-light text-[#8E8E93] dark:bg-fill-dark'
                        }`}
                      >
                        <GraduationCap className="h-3 w-3" />
                        <span>
                          {showClasses ? `Cours (${dayClasses.length})` : `Afficher cours (${dayClasses.length})`}
                        </span>
                      </button>
                    )}
                  </div>
                  {timelineItems.length > 0 && (
                    <div className="ios-group">
                      {timelineItems.map((item, idx) => (
                        <div key={item.kind === 'task' ? item.task.id : item.event.id}>
                          {idx > 0 && <div className="ios-hairline ml-[52px]" />}
                          {nowInsertIndex === idx && renderNowLine()}
                          {item.kind === 'class' ? (
                            <ScheduleEventRow event={item.event} />
                          ) : (
                            <TaskItem
                              task={item.task}
                              goal={item.task.goal_id ? goalsById.get(item.task.goal_id) : undefined}
                              onToggle={(t) => void toggleTask(t)}
                              onDelete={(id) => void deleteTask(id)}
                              onEdit={openEdit}
                            />
                          )}
                        </div>
                      ))}
                      {nowInsertIndex === timelineItems.length && renderNowLine()}
                    </div>
                  )}
                </div>
              )}

              {singleDayGroups.untimed.length > 0 && (
                <div className="space-y-1.5">
                  {singleDayGroups.timed.length > 0 && (
                    <p className="px-4 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                      Rappels du jour
                    </p>
                  )}
                  <div className="ios-group">
                    {singleDayGroups.untimed.map((task, idx) => (
                      <div key={task.id}>
                        {idx > 0 && <div className="ios-hairline ml-[52px]" />}
                        <TaskItem
                          task={task}
                          goal={task.goal_id ? goalsById.get(task.goal_id) : undefined}
                          onToggle={(t) => void toggleTask(t)}
                          onDelete={(id) => void deleteTask(id)}
                          onEdit={openEdit}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {singleDayGroups.completed.length > 0 && (
                <div className="space-y-1.5">
                  {statusFilter === 'all' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setCompletedOpen((v) => !v)}
                        className="flex min-h-[38px] w-full items-center justify-between px-4 text-[13px] font-semibold text-[#8E8E93] active:opacity-60"
                      >
                        <span className="tabular-nums">
                          Terminées ({singleDayGroups.completed.length})
                        </span>
                        {completedOpen ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>
                      {completedOpen && (
                        <div className="ios-group">
                          {singleDayGroups.completed.map((task, idx) => (
                            <div key={task.id}>
                              {idx > 0 && <div className="ios-hairline ml-[52px]" />}
                              <TaskItem
                                task={task}
                                compact
                                goal={task.goal_id ? goalsById.get(task.goal_id) : undefined}
                                onToggle={(t) => void toggleTask(t)}
                                onDelete={(id) => void deleteTask(id)}
                                onEdit={openEdit}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="ios-group">
                      {singleDayGroups.completed.map((task, idx) => (
                        <div key={task.id}>
                          {idx > 0 && <div className="ios-hairline ml-[52px]" />}
                          <TaskItem
                            task={task}
                            goal={task.goal_id ? goalsById.get(task.goal_id) : undefined}
                            onToggle={(t) => void toggleTask(t)}
                            onDelete={(id) => void deleteTask(id)}
                            onEdit={openEdit}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={openCreate}
                className="flex min-h-[44px] items-center gap-2 px-3 text-[15px] font-medium text-accent transition active:opacity-50"
              >
                <Plus className="h-5 w-5" />
                <span>Nouveau rappel</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* VIEW 2: À PLANIFIER (INBOX) */}
      {subView === 'inbox' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <form
              onSubmit={handleQuickAdd}
              className="flex min-h-[42px] min-w-0 flex-1 items-center gap-1.5 rounded-[12px] bg-[#E5E5EA]/75 pl-3.5 pr-1.5 dark:bg-card-dark"
            >
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Capturer dans À planifier…"
                aria-label="Capturer une tâche sans date"
                className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#8E8E93]"
              />
              {quickTitle.trim() && (
                <button
                  type="submit"
                  aria-label="Ajouter à À planifier"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg transition active:scale-90"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </form>

            <button
              type="button"
              onClick={() =>
                setInboxGroupBy((g) => (g === 'priority' ? 'category' : 'priority'))
              }
              className="min-h-[42px] shrink-0 rounded-[12px] bg-[#E5E5EA]/75 px-3 text-[12.5px] font-semibold text-accent transition active:opacity-60 dark:bg-card-dark"
            >
              {inboxGroupBy === 'priority' ? 'Par priorité' : 'Par catégorie'}
            </button>
          </div>

          {inboxTasks.length === 0 ? (
            <div className="ios-group px-5 py-9 text-center">
              <Inbox className="mx-auto mb-2 h-8 w-8 text-accent" />
              <p className="text-[15px] font-semibold">Boîte de réception vide</p>
              <p className="mt-1 text-[12.5px] text-[#8E8E93]">
                Appuie sur + en haut à droite et laisse la date vide pour capturer une tâche sans la planifier.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {groupedInbox.map((group) => (
                <div key={group.key} className="space-y-1.5">
                  <h3 className="px-4 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                    {group.label} ({group.items.length})
                  </h3>
                  <div className="ios-group">
                    {group.items.map((task, idx) => (
                      <div key={task.id}>
                        {idx > 0 && <div className="ios-hairline ml-[52px]" />}
                        <TaskItem
                          task={task}
                          hideTimeBlock
                          goal={task.goal_id ? goalsById.get(task.goal_id) : undefined}
                          onToggle={(t) => void toggleTask(t)}
                          onDelete={(id) => void deleteTask(id)}
                          onEdit={openEdit}
                          onSchedule={openQuickSchedule}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: IDÉES / TEMPS LIBRE */}
      {subView === 'ideas' && (
        <div className="space-y-4">
          <form
            onSubmit={handleQuickAdd}
            className="flex min-h-[42px] items-center gap-1.5 rounded-[12px] bg-[#E5E5EA]/75 pl-3.5 pr-1.5 dark:bg-card-dark"
          >
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Ajouter une envie ou idée…"
              aria-label="Ajouter une idée"
              className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#8E8E93]"
            />
            {quickTitle.trim() && (
              <button
                type="submit"
                aria-label="Ajouter l'idée"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg transition active:scale-90"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </form>

          {ideas.length === 0 ? (
            <div className="ios-group px-5 py-9 text-center">
              <Lightbulb className="mx-auto mb-2 h-8 w-8 text-[#64D2FF]" />
              <p className="text-[15px] font-semibold">Boîte à idées vide</p>
              <p className="mt-1 text-[12.5px] text-[#8E8E93]">
                Note ici tes envies de sorties, voyages ou activités.
              </p>
            </div>
          ) : (
            <div className="ios-group">
              {ideas.map((idea, idx) => (
                <div key={idea.id}>
                  {idx > 0 && <div className="ios-hairline ml-4" />}
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#64D2FF]" />
                      <p className="text-[14.5px] leading-snug">{idea.title}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handlePlanIdeaToday(idea)}
                        className="min-h-[34px] rounded-full bg-accent/15 px-3 text-[12px] font-semibold text-accent transition active:opacity-65"
                      >
                        + Aujourd’hui
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteTask(idea.id)}
                        aria-label="Supprimer l'idée"
                        className="flex h-9 w-8 items-center justify-center rounded-full text-[#8E8E93] transition hover:text-[#FF453A]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <TaskFormModal
        open={modalOpen}
        initialTask={editingTask}
        defaultDate={createDefaults.date}
        defaultTimeBlock={createDefaults.timeBlock}
        goals={goals}
        onClose={() => setModalOpen(false)}
        onSave={saveTask}
        onDelete={deleteTask}
      />

      {/* Quick Schedule Modal for Inbox tasks */}
      <ModalSheet
        open={Boolean(schedulingTask)}
        onClose={() => setSchedulingTask(null)}
        title="Planifier la tâche"
        subtitle={schedulingTask?.title}
      >
        {schedulingTask && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void applyScheduleDate(todayKey)}
                className="flex min-h-[46px] flex-col items-center justify-center rounded-xl bg-accent/15 px-2 text-accent transition active:scale-95"
              >
                <span className="text-[13px] font-semibold">Aujourd&apos;hui</span>
              </button>
              <button
                type="button"
                onClick={() => void applyScheduleDate(tomorrowKey)}
                className="flex min-h-[46px] flex-col items-center justify-center rounded-xl bg-bg-light px-2 transition active:scale-95 dark:bg-fill-dark"
              >
                <span className="text-[13px] font-semibold">Demain</span>
              </button>
              <button
                type="button"
                onClick={() => void applyScheduleDate(nextMondayKey)}
                className="flex min-h-[46px] flex-col items-center justify-center rounded-xl bg-bg-light px-2 transition active:scale-95 dark:bg-fill-dark"
              >
                <span className="text-[13px] font-semibold">Lundi pro.</span>
              </button>
            </div>

            <div className="ios-hairline" />

            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#8E8E93]">
                Ou choisir une autre date
              </label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={customScheduleDate}
                  onChange={(e) => setCustomScheduleDate(e.target.value)}
                  className="min-h-[44px] flex-1 rounded-xl bg-bg-light px-3 text-[14px] outline-none dark:bg-fill-dark"
                />
                <button
                  type="button"
                  disabled={!customScheduleDate}
                  onClick={() => void applyScheduleDate(customScheduleDate)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-4 text-[14px] font-semibold text-accent-fg disabled:opacity-40"
                >
                  <Calendar className="h-4 w-4" />
                  <span>Planifier</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
