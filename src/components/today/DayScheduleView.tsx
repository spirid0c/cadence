import { Check, ChevronDown, Eye, EyeOff, GraduationCap, MapPin, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Goal, ScheduleEvent, Task, TaskCategory } from '../../types';
import {
  computeFreeSlots,
  parseTimeBlockInterval,
  type TimeInterval,
} from '../../utils/taskRollover';
import { TaskItem } from './TaskItem';

interface DayScheduleViewProps {
  selectedDate: string;
  isToday: boolean;
  nowMinutes: number;
  nowLabel: string;
  timedTasks: Task[];
  untimedTasks: Task[];
  completedTasks: Task[];
  classes: ScheduleEvent[];
  showClasses: boolean;
  goalsById: Map<string, Goal>;
  onToggleTask: (task: Task) => void;
  onDeleteTask: (id: string) => void;
  onEditTask: (task: Task) => void;
  onCreateInSlot: (dateKey: string, timeBlock: string) => void;
}

const PX_PER_HOUR = 64;
const PX_PER_MIN = PX_PER_HOUR / 60;

type BlockItem =
  | {
      kind: 'class';
      id: string;
      start: number;
      end: number;
      event: ScheduleEvent;
    }
  | {
      kind: 'task';
      id: string;
      start: number;
      end: number;
      task: Task;
    };

interface PositionedBlock {
  item: BlockItem;
  col: number;
  totalCols: number;
}

const CATEGORY_STYLES: Record<
  TaskCategory,
  { bg: string; border: string; text: string }
> = {
  Études: {
    bg: 'bg-[#0A84FF]/16 dark:bg-[#0A84FF]/22',
    border: 'border-[#0A84FF]',
    text: 'text-[#0A84FF]',
  },
  Carrière: {
    bg: 'bg-[#BF5AF2]/16 dark:bg-[#BF5AF2]/22',
    border: 'border-[#BF5AF2]',
    text: 'text-[#BF5AF2]',
  },
  'Admin & Finances': {
    bg: 'bg-[#FF9F0A]/16 dark:bg-[#FF9F0A]/22',
    border: 'border-[#FF9F0A]',
    text: 'text-[#FF9F0A]',
  },
  Perso: {
    bg: 'bg-[#FF375F]/14 dark:bg-[#FF375F]/20',
    border: 'border-[#FF375F]',
    text: 'text-[#FF375F]',
  },
  Sport: {
    bg: 'bg-[#30D158]/16 dark:bg-[#30D158]/22',
    border: 'border-[#30D158]',
    text: 'text-[#30D158]',
  },
  Idées: {
    bg: 'bg-[#64D2FF]/16 dark:bg-[#64D2FF]/22',
    border: 'border-[#64D2FF]',
    text: 'text-[#64D2FF]',
  },
};

function layoutOverlappingBlocks(items: BlockItem[]): PositionedBlock[] {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);

  // Partition into connected overlap clusters so columns are only shared when needed
  const clusters: BlockItem[][] = [];
  let currentCluster: BlockItem[] = [];
  let clusterEnd = -1;

  for (const item of sorted) {
    if (currentCluster.length === 0 || item.start < clusterEnd) {
      currentCluster.push(item);
      if (item.end > clusterEnd) clusterEnd = item.end;
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = item.end;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  const positioned: PositionedBlock[] = [];
  for (const cluster of clusters) {
    const laneEnds: number[] = [];
    const assigned: Array<{ item: BlockItem; col: number }> = [];

    for (const item of cluster) {
      let lane = laneEnds.findIndex((endMin) => endMin <= item.start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(item.end);
      } else {
        laneEnds[lane] = item.end;
      }
      assigned.push({ item, col: lane });
    }

    const totalCols = Math.max(1, laneEnds.length);
    for (const entry of assigned) {
      positioned.push({ item: entry.item, col: entry.col, totalCols });
    }
  }

  return positioned;
}

export function DayScheduleView({
  selectedDate,
  isToday,
  nowMinutes,
  nowLabel,
  timedTasks,
  untimedTasks,
  completedTasks,
  classes,
  showClasses,
  goalsById,
  onToggleTask,
  onDeleteTask,
  onEditTask,
  onCreateInSlot,
}: DayScheduleViewProps) {
  const [untimedOpen, setUntimedOpen] = useState(false);
  const [hideCompleted, setHideCompleted] = useState(false);

  const completedTimedCount = useMemo(
    () => completedTasks.filter((t) => parseTimeBlockInterval(t.time_block) !== null).length,
    [completedTasks]
  );

  // Include completed timed tasks in the grid unless user chose to hide completed blocks
  const allTimedTasks = useMemo(() => {
    const map = new Map<string, Task>();
    for (const t of timedTasks) map.set(t.id, t);
    if (!hideCompleted) {
      for (const t of completedTasks) {
        if (parseTimeBlockInterval(t.time_block) !== null) {
          map.set(t.id, t);
        }
      }
    }
    return Array.from(map.values());
  }, [timedTasks, completedTasks, hideCompleted]);

  const rawBlocks = useMemo<BlockItem[]>(() => {
    const list: BlockItem[] = [];
    if (showClasses) {
      for (const ev of classes) {
        const iv = parseTimeBlockInterval(ev.time_block);
        if (!iv) continue;
        list.push({
          kind: 'class',
          id: ev.id,
          start: iv.start,
          end: Math.max(iv.start + 30, iv.end),
          event: ev,
        });
      }
    }
    for (const task of allTimedTasks) {
      const iv = parseTimeBlockInterval(task.time_block);
      if (!iv) continue;
      list.push({
        kind: 'task',
        id: task.id,
        start: iv.start,
        end: Math.max(iv.start + 30, iv.end),
        task,
      });
    }
    return list;
  }, [classes, showClasses, allTimedTasks]);

  const { startHour, endHour } = useMemo(() => {
    let minH = 8;
    let maxH = 21;
    for (const b of rawBlocks) {
      minH = Math.min(minH, Math.floor(b.start / 60));
      maxH = Math.max(maxH, Math.ceil(b.end / 60));
    }
    return {
      startHour: Math.max(6, minH),
      endHour: Math.min(23, Math.max(minH + 8, maxH)),
    };
  }, [rawBlocks]);

  const startMin = startHour * 60;
  const endMin = endHour * 60;
  const totalHeight = (endHour - startHour) * PX_PER_HOUR;

  const hours = useMemo(
    () => Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i),
    [startHour, endHour]
  );

  const positionedBlocks = useMemo(() => layoutOverlappingBlocks(rawBlocks), [rawBlocks]);

  const freeSlots = useMemo(() => {
    const occupied: TimeInterval[] = [];
    for (const b of rawBlocks) {
      if (b.kind === 'class' && b.event.cancelled) continue;
      occupied.push({ start: b.start, end: b.end });
    }
    return computeFreeSlots(
      occupied,
      45,
      Math.max(startMin, 8 * 60 + 30),
      Math.min(endMin, 21 * 60 + 30)
    );
  }, [rawBlocks, startMin, endMin]);

  const showNowLine = isToday && nowMinutes >= startMin && nowMinutes <= endMin;
  const nowTop = (nowMinutes - startMin) * PX_PER_MIN;

  return (
    <div className="space-y-3">
      {/* Collapsed-by-default all-day / untimed tasks accordion */}
      {untimedTasks.length > 0 && (
        <div className="ios-group overflow-hidden">
          <button
            type="button"
            onClick={() => setUntimedOpen((v) => !v)}
            aria-expanded={untimedOpen}
            className="flex min-h-[42px] w-full items-center justify-between gap-2 px-4 py-2 text-left transition active:bg-black/5 dark:active:bg-white/5"
          >
            <span className="text-[12.5px] font-semibold text-[#8E8E93] tabular-nums">
              Sans horaire ({untimedTasks.length})
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[#8E8E93] transition-transform duration-200 ${
                untimedOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
          {untimedOpen && (
            <div>
              <div className="ios-hairline" />
              {untimedTasks.map((task, idx) => (
                <div key={task.id}>
                  {idx > 0 && <div className="ios-hairline ml-[52px]" />}
                  <TaskItem
                    task={task}
                    compact
                    goal={task.goal_id ? goalsById.get(task.goal_id) : undefined}
                    onToggle={onToggleTask}
                    onDelete={onDeleteTask}
                    onEdit={onEditTask}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {completedTimedCount > 0 && (
        <div className="flex justify-end px-1">
          <button
            type="button"
            onClick={() => setHideCompleted((v) => !v)}
            className="inline-flex min-h-[28px] items-center gap-1.5 rounded-full bg-fill-light/80 px-2.5 text-[11px] font-medium text-[#8E8E93] transition active:opacity-65 dark:bg-card-dark"
          >
            {hideCompleted ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            <span>
              {hideCompleted
                ? `Afficher faites (${completedTimedCount})`
                : `Masquer faites (${completedTimedCount})`}
            </span>
          </button>
        </div>
      )}

      {/* Vertical Hour Grid (Apple Calendar / Structured style) */}
      <div className="ios-group overflow-hidden px-2 py-3">
        <div className="relative" style={{ height: `${totalHeight + 16}px` }}>
          {/* Hour lines */}
          {hours.map((h) => {
            const top = (h - startHour) * PX_PER_HOUR + 8;
            return (
              <div
                key={h}
                className="pointer-events-none absolute left-0 right-0 flex items-start"
                style={{ top: `${top}px` }}
              >
                <span className="w-[44px] -translate-y-2 pr-2 text-right text-[11px] font-medium text-[#8E8E93] tabular-nums">
                  {String(h).padStart(2, '0')}:00
                </span>
                <div className="h-[0.5px] flex-1 bg-black/10 dark:bg-white/10" />
              </div>
            );
          })}

          {/* Half-hour subtle guides */}
          {hours.slice(0, -1).map((h) => {
            const top = (h - startHour) * PX_PER_HOUR + PX_PER_HOUR / 2 + 8;
            return (
              <div
                key={`half-${h}`}
                className="pointer-events-none absolute left-[44px] right-0 border-t border-dashed border-black/[0.04] dark:border-white/[0.045]"
                style={{ top: `${top}px` }}
              />
            );
          })}

          {/* Interactive Free-Slot Blocks & Scheduled Items */}
          <div className="absolute bottom-2 left-[48px] right-1 top-2">
            {freeSlots.map((slot) => {
              const top = (slot.start - startMin) * PX_PER_MIN + 2;
              const height = Math.max(28, (slot.end - slot.start) * PX_PER_MIN - 4);
              return (
                <button
                  key={`free-${slot.start}-${slot.end}`}
                  type="button"
                  onClick={() => onCreateInSlot(selectedDate, slot.suggestedTimeBlock)}
                  style={{ top: `${top}px`, height: `${height}px` }}
                  className="group absolute left-0 right-0 flex items-center justify-center rounded-xl border border-dashed border-success/25 bg-success/[0.04] px-2 text-[11.5px] font-medium text-success/80 transition hover:bg-success/10 active:scale-[0.99]"
                >
                  <span className="inline-flex items-center gap-1 rounded-full bg-bg-light/70 px-2.5 py-0.5 dark:bg-bg-dark/60">
                    <Plus className="h-3 w-3" />
                    <span className="tabular-nums">Libre · {slot.durationLabel}</span>
                  </span>
                </button>
              );
            })}

            {/* Positioned Classes & Tasks */}
            {positionedBlocks.map(({ item, col, totalCols }) => {
              const top = (item.start - startMin) * PX_PER_MIN + 1;
              const rawHeight = (item.end - item.start) * PX_PER_MIN - 2;
              const height = Math.max(32, rawHeight);
              const widthPct = 100 / totalCols;
              const leftPct = col * widthPct;
              const compact = height < 50;

              if (item.kind === 'class') {
                const ev = item.event;
                const isExam = ev.course_type === 'DS';
                const isCancelled = Boolean(ev.cancelled);
                const bg = isCancelled
                  ? 'bg-fill-light/70 dark:bg-fill-dark/60 border-[#636366] opacity-55'
                  : isExam
                    ? 'bg-[#FF9F0A]/18 dark:bg-[#FF9F0A]/22 border-[#FF9F0A]'
                    : 'bg-[#5E81F4]/16 dark:bg-[#5E81F4]/22 border-[#5E81F4]';
                const accent = isCancelled
                  ? 'text-[#8E8E93]'
                  : isExam
                    ? 'text-[#FF9F0A]'
                    : 'text-[#5E81F4]';

                return (
                  <div
                    key={item.id}
                    style={{
                      top: `${top}px`,
                      height: `${height}px`,
                      left: `calc(${leftPct}% + 1px)`,
                      width: `calc(${widthPct}% - 2px)`,
                    }}
                    className="absolute z-10 overflow-hidden rounded-[11px] bg-white shadow-sm dark:bg-[#161820]"
                  >
                    <div
                      className={`flex h-full w-full flex-col justify-start border-l-[3.5px] px-2.5 py-1.5 ${bg}`}
                    >
                      <div className="flex items-center gap-1 min-w-0">
                        <GraduationCap className={`h-3 w-3 shrink-0 ${accent}`} />
                        <p
                          className={`truncate text-[12.5px] font-semibold leading-tight ${
                            isCancelled ? 'line-through text-[#8E8E93]' : ''
                          }`}
                        >
                          {ev.title}
                        </p>
                        {ev.course_type && (
                          <span
                            className={`ml-auto shrink-0 rounded px-1 py-0.5 text-[9.5px] font-bold uppercase ${accent}`}
                          >
                            {ev.course_type}
                          </span>
                        )}
                      </div>
                      {!compact && (
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#8E8E93] tabular-nums">
                          <span className="shrink-0">{ev.time_block}</span>
                          {ev.location && (
                            <span className="inline-flex min-w-0 items-center gap-0.5 truncate">
                              <MapPin className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{ev.location}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              // Task block
              const task = item.task;
              const style = CATEGORY_STYLES[task.category] ?? CATEGORY_STYLES.Perso;
              const borderOverride =
                task.priority === 'high' && !task.completed ? 'border-[#FF453A]' : style.border;

              return (
                <div
                  key={item.id}
                  style={{
                    top: `${top}px`,
                    height: `${height}px`,
                    left: `calc(${leftPct}% + 1px)`,
                    width: `calc(${widthPct}% - 2px)`,
                  }}
                  className="absolute z-20 overflow-hidden rounded-[11px] bg-white shadow-sm dark:bg-[#161820]"
                >
                  <div
                    className={`flex h-full w-full items-start gap-2 border-l-[3.5px] px-2 py-1.5 transition ${
                      task.completed
                        ? 'bg-fill-light/70 border-success/60 opacity-65 dark:bg-fill-dark/65'
                        : `${style.bg} ${borderOverride}`
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(task)}
                      aria-label={task.completed ? 'Marquer à faire' : 'Marquer terminée'}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.6px] transition active:scale-90 ${
                        task.completed
                          ? 'border-success bg-success text-black'
                          : 'border-[#8E8E93]/70 bg-bg-light/60 dark:bg-bg-dark/40'
                      }`}
                    >
                      {task.completed && <Check className="h-3 w-3" strokeWidth={3} />}
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      className="min-w-0 flex-1 text-left active:opacity-70"
                    >
                      <p
                        className={`truncate text-[12.5px] font-semibold leading-tight ${
                          task.completed ? 'line-through text-[#8E8E93]' : ''
                        }`}
                      >
                        {task.title}
                      </p>
                      {!compact && (
                        <p className="mt-0.5 truncate text-[11px] text-[#8E8E93] tabular-nums">
                          {task.time_block}
                          {task.category ? ` · ${task.category}` : ''}
                        </p>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live red current-time indicator */}
          {showNowLine && (
            <div
              className="pointer-events-none absolute left-0 right-0 z-30 flex items-center"
              style={{ top: `${nowTop + 8}px` }}
            >
              <span className="w-[44px] -translate-y-1/2 pr-1 text-right text-[10px] font-bold text-[#FF453A] tabular-nums">
                {nowLabel}
              </span>
              <span className="-ml-1 h-2 w-2 -translate-y-1/2 rounded-full bg-[#FF453A]" />
              <div className="h-[1.5px] flex-1 -translate-y-1/2 bg-[#FF453A]" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
