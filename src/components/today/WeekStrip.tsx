import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, type TouchEvent } from 'react';
import type { Task } from '../../types';
import {
  addDays,
  formatDayShort,
  formatWeekRange,
  getWeekDays,
  getWeekStartMonday,
  toDateKey,
} from '../../utils/date';

interface WeekStripProps {
  selectedDate: string;
  weekView: boolean;
  tasks: Task[];
  onSelectDate: (dateKey: string) => void;
  onToggleWeekView: (next: boolean) => void;
}

export function WeekStrip({
  selectedDate,
  weekView,
  tasks,
  onSelectDate,
  onToggleWeekView,
}: WeekStripProps) {
  const today = toDateKey();
  const monday = getWeekStartMonday(selectedDate);
  const weekDays = getWeekDays(selectedDate);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const tasksByDate = new Map<string, { total: number; done: number }>();
  for (const t of tasks) {
    const entry = tasksByDate.get(t.date) ?? { total: 0, done: 0 };
    entry.total += 1;
    if (t.completed) entry.done += 1;
    tasksByDate.set(t.date, entry);
  }

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      onSelectDate(addDays(selectedDate, dx < 0 ? 7 : -7));
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="py-1"
    >
      <div className="mb-1.5 flex items-center justify-between">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onSelectDate(addDays(monday, -7))}
            aria-label="Semaine précédente"
            className="flex h-9 w-8 items-center justify-center rounded-full text-accent transition active:opacity-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-[13px] font-semibold tracking-tight text-slate-700 dark:text-white/90 tabular-nums">
            {formatWeekRange(monday)}
          </span>
          <button
            type="button"
            onClick={() => onSelectDate(addDays(monday, 7))}
            aria-label="Semaine suivante"
            className="flex h-9 w-8 items-center justify-center rounded-full text-accent transition active:opacity-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onToggleWeekView(!weekView)}
          className={`min-h-[30px] rounded-full px-3 text-[12px] font-semibold transition active:opacity-60 ${
            weekView
              ? 'bg-accent text-accent-fg'
              : 'bg-fill-light text-slate-700 dark:bg-card-dark dark:text-white/80'
          }`}
        >
          Semaine
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {weekDays.map((dayKey) => {
          const { label, dayNum } = formatDayShort(dayKey);
          const shortInitial = label.slice(0, 1).toUpperCase();
          const isSelected = !weekView && selectedDate === dayKey;
          const isToday = dayKey === today;
          const stats = tasksByDate.get(dayKey);
          const allDone = stats && stats.total > 0 && stats.done === stats.total;
          const hasPending = stats && stats.done < stats.total;

          return (
            <button
              key={dayKey}
              type="button"
              onClick={() => {
                onToggleWeekView(false);
                onSelectDate(dayKey);
              }}
              className="flex min-h-[54px] flex-col items-center justify-center gap-1 py-1 transition active:opacity-60"
            >
              <span
                className={`text-[10px] font-semibold uppercase ${
                  isSelected
                    ? 'text-accent'
                    : isToday
                      ? 'text-accent'
                      : 'text-[#8E8E93]'
                }`}
              >
                {shortInitial}
              </span>

              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full text-[16px] font-semibold tabular-nums transition ${
                  isSelected
                    ? 'bg-accent text-accent-fg'
                    : isToday
                      ? 'bg-accent/15 text-accent'
                      : 'text-slate-900 dark:text-white'
                }`}
              >
                {dayNum}
              </span>

              <span
                className={`h-1 w-1 rounded-full ${
                  allDone
                    ? 'bg-success'
                    : hasPending
                      ? 'bg-[#8E8E93]/70'
                      : 'bg-transparent'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
