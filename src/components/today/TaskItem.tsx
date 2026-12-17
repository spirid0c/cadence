import { Calendar, Check, ChevronRight, Trash2 } from 'lucide-react';
import { useRef, useState, type TouchEvent } from 'react';
import type { Goal, Task, TaskCategory } from '../../types';
import { formatTimeBlock } from '../../utils/date';

export const CATEGORY_STYLES: Record<
  TaskCategory,
  { ring: string; fill: string; text: string }
> = {
  Études: {
    ring: 'border-[#BF5AF2]',
    fill: 'border-[#BF5AF2] bg-[#BF5AF2] text-white',
    text: 'text-[#BF5AF2]',
  },
  Carrière: {
    ring: 'border-accent',
    fill: 'border-accent bg-accent text-accent-fg',
    text: 'text-accent',
  },
  'Admin & Finances': {
    ring: 'border-[#FF9F0A]',
    fill: 'border-[#FF9F0A] bg-[#FF9F0A] text-black',
    text: 'text-[#FF9F0A]',
  },
  Perso: {
    ring: 'border-[#FF375F]',
    fill: 'border-[#FF375F] bg-[#FF375F] text-white',
    text: 'text-[#FF375F]',
  },
  Sport: {
    ring: 'border-success',
    fill: 'border-success bg-success text-black',
    text: 'text-success',
  },
  Idées: {
    ring: 'border-[#64D2FF]',
    fill: 'border-[#64D2FF] bg-[#64D2FF] text-black',
    text: 'text-[#64D2FF]',
  },
};

interface TaskItemProps {
  task: Task;
  goal?: Goal;
  compact?: boolean;
  hideTimeBlock?: boolean;
  onToggle: (task: Task) => void;
  onDelete: (id: string) => void;
  onEdit: (task: Task) => void;
  onSchedule?: (task: Task) => void;
}

export function TaskItem({
  task,
  goal,
  compact = false,
  hideTimeBlock = false,
  onToggle,
  onDelete,
  onEdit,
  onSchedule,
}: TaskItemProps) {
  const catStyle = CATEGORY_STYLES[task.category] ?? CATEGORY_STYLES.Perso;
  const [offsetX, setOffsetX] = useState(0);
  const [swiping, setSwiping] = useState(false);
  const touchRef = useRef<{ x: number; y: number; locked: 'h' | 'v' | null }>({
    x: 0,
    y: 0,
    locked: null,
  });

  const handleToggle = () => {
    try {
      navigator.vibrate?.(12);
    } catch {
      // Ignore vibration errors
    }
    onToggle(task);
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    touchRef.current = { x: t.clientX, y: t.clientY, locked: null };
    setSwiping(true);
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    const dx = t.clientX - touchRef.current.x;
    const dy = t.clientY - touchRef.current.y;

    if (!touchRef.current.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      touchRef.current.locked = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'h' : 'v';
    }

    if (touchRef.current.locked === 'h') {
      const clamped = Math.max(-108, Math.min(108, dx));
      setOffsetX(clamped);
    }
  };

  const handleTouchEnd = () => {
    const finalX = offsetX;
    setSwiping(false);
    setOffsetX(0);
    if (touchRef.current.locked !== 'h') return;

    if (finalX > 72) {
      handleToggle();
    } else if (finalX < -72) {
      try {
        navigator.vibrate?.(18);
      } catch {
        // Ignore
      }
      onDelete(task.id);
    }
  };

  const displayTimeBlock = formatTimeBlock(task.time_block);
  const metaParts: string[] = [];
  if (!hideTimeBlock && displayTimeBlock) metaParts.push(displayTimeBlock);
  metaParts.push(task.category);
  if (goal) metaParts.push(goal.title);

  return (
    <div className="relative overflow-hidden">
      {/* Swipe background */}
      {offsetX !== 0 && (
        <div
          className={`absolute inset-0 flex items-center justify-between px-4 text-xs font-semibold text-white ${
            offsetX > 0 ? 'bg-[#30D158]' : 'bg-[#FF453A]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-4 w-4" />
            {task.completed ? 'À faire' : 'Terminer'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            Supprimer
            <Trash2 className="h-4 w-4" />
          </span>
        </div>
      )}

      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          transform: offsetX ? `translateX(${offsetX}px)` : undefined,
          transition: swiping ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative flex items-center bg-card-light pl-2 pr-3 dark:bg-card-dark"
      >
        <button
          type="button"
          onClick={handleToggle}
          aria-label={task.completed ? 'Marquer comme à faire' : 'Marquer comme terminée'}
          className="flex h-11 w-11 shrink-0 items-center justify-center transition active:scale-90"
        >
          <span
            className={`flex ${
              compact ? 'h-5 w-5' : 'h-[22px] w-[22px]'
            } items-center justify-center rounded-full border-[1.8px] transition ${
              task.completed
                ? `animate-check-pop ${catStyle.fill}`
                : `${catStyle.ring} bg-transparent`
            }`}
          >
            {task.completed && <Check className="h-3 w-3" strokeWidth={3} />}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onEdit(task)}
          className={`flex min-w-0 flex-1 items-center justify-between gap-2 text-left ${
            compact ? 'min-h-[44px] py-2' : 'min-h-[52px] py-2.5'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              {task.priority === 'high' && !task.completed && (
                <span className="text-[13px] font-bold text-[#FF453A]" aria-label="Priorité haute">
                  !
                </span>
              )}
              <span
                className={`${
                  compact ? 'text-[14px]' : 'text-[15.5px]'
                } font-normal leading-snug tracking-[-0.01em] transition ${
                  task.completed
                    ? 'line-through text-[#8E8E93]'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {task.title}
              </span>
            </div>

            {!compact && metaParts.length > 0 && (
              <p className="mt-0.5 truncate text-[12.5px] text-[#8E8E93] tabular-nums">
                {metaParts.join(' · ')}
              </p>
            )}
          </div>

          {!onSchedule && (
            <ChevronRight className="h-4 w-4 shrink-0 text-[#C7C7CC] dark:text-[#48484A]" />
          )}
        </button>

        {onSchedule && !task.completed && (
          <button
            type="button"
            onClick={() => onSchedule(task)}
            aria-label="Planifier une date"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/12 text-accent transition active:scale-90"
          >
            <Calendar className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
