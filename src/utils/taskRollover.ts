import type { ScheduleEvent, Task, TaskPriority } from '../types';
import { addDays, formatTimeBlock, parseDateKey } from './date';

export const DAY_START_MIN = 8 * 60 + 30; // 08:30
export const DAY_END_MIN = 21 * 60 + 30; // 21:30
export const DEFAULT_TASK_DURATION_MIN = 60;
const BUFFER_MIN = 15;

export interface TimeInterval {
  start: number;
  end: number;
}

export interface ScheduledSlot extends TimeInterval {
  formatted: string;
}

function priorityRank(p: TaskPriority): number {
  return p === 'high' ? 0 : p === 'medium' ? 1 : 2;
}

function roundUpTo15(mins: number): number {
  return Math.ceil(mins / 15) * 15;
}

export function formatMinutesAsTime(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseTimeBlockInterval(timeBlock?: string): (TimeInterval & { duration: number }) | null {
  const normalized = formatTimeBlock(timeBlock);
  if (!normalized) return null;

  const matches = [...normalized.matchAll(/(\d{1,2})\s*[:hH]\s*(\d{2})?/g)];
  if (matches.length === 0) return null;

  const startH = Number(matches[0][1]);
  const startM = Number(matches[0][2] ?? 0);
  if (Number.isNaN(startH) || Number.isNaN(startM) || startH > 23 || startM > 59) {
    return null;
  }
  const start = startH * 60 + startM;

  let duration = DEFAULT_TASK_DURATION_MIN;
  if (matches.length >= 2) {
    const endH = Number(matches[1][1]);
    const endM = Number(matches[1][2] ?? 0);
    if (!Number.isNaN(endH) && !Number.isNaN(endM) && endH <= 24 && endM <= 59) {
      const rawEnd = endH * 60 + endM;
      if (rawEnd > start) {
        duration = Math.max(15, Math.min(240, rawEnd - start));
      }
    }
  }

  return {
    start,
    end: Math.min(24 * 60, start + duration),
    duration,
  };
}

function findLargestGapInWindow(
  occupied: TimeInterval[],
  durationMin: number,
  windowStart: number,
  windowEnd: number
): ScheduledSlot | null {
  if (windowEnd - windowStart < durationMin) return null;

  const clipped = occupied
    .map((iv) => ({
      start: Math.max(windowStart, iv.start),
      end: Math.min(windowEnd, iv.end),
    }))
    .filter((iv) => iv.end > iv.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: TimeInterval[] = [];
  for (const iv of clipped) {
    const last = merged[merged.length - 1];
    if (!last || iv.start > last.end) {
      merged.push({ ...iv });
    } else if (iv.end > last.end) {
      last.end = iv.end;
    }
  }

  const gaps: Array<{ start: number; end: number; length: number; afterTask: boolean }> = [];
  let cursor = windowStart;
  for (const iv of merged) {
    if (iv.start > cursor) {
      gaps.push({
        start: cursor,
        end: iv.start,
        length: iv.start - cursor,
        afterTask: cursor > windowStart,
      });
    }
    if (iv.end > cursor) cursor = iv.end;
  }
  if (windowEnd > cursor) {
    gaps.push({
      start: cursor,
      end: windowEnd,
      length: windowEnd - cursor,
      afterTask: cursor > windowStart,
    });
  }

  const fitting = gaps.filter((g) => g.length >= durationMin);
  if (fitting.length === 0) return null;

  // Choose the largest available gap (tie-break: earliest in the day)
  fitting.sort((a, b) => b.length - a.length || a.start - b.start);
  const best = fitting[0];

  let start = best.start;
  if (best.afterTask && best.length >= durationMin + BUFFER_MIN) {
    start = best.start + BUFFER_MIN;
  }
  const rounded = roundUpTo15(start);
  if (rounded + durationMin <= best.end) {
    start = rounded;
  }
  const end = start + durationMin;

  return {
    start,
    end,
    formatted: `${formatMinutesAsTime(start)} - ${formatMinutesAsTime(end)}`,
  };
}

export function findMostAvailableSlot(
  occupied: TimeInterval[],
  durationMin: number = DEFAULT_TASK_DURATION_MIN,
  nowMinutes?: number
): ScheduledSlot | null {
  const safeDuration = Math.max(15, Math.min(240, durationMin));
  const preferredStart =
    typeof nowMinutes === 'number'
      ? Math.max(DAY_START_MIN, roundUpTo15(nowMinutes))
      : DAY_START_MIN;

  // Prefer remaining slots from now until 21:30
  if (preferredStart < DAY_END_MIN) {
    const slot = findLargestGapInWindow(occupied, safeDuration, preferredStart, DAY_END_MIN);
    if (slot) return slot;
  }

  // Fallback to full day window (08:30 - 21:30)
  if (preferredStart > DAY_START_MIN) {
    return findLargestGapInWindow(occupied, safeDuration, DAY_START_MIN, DAY_END_MIN);
  }

  return null;
}

export interface FreeSlot extends TimeInterval {
  duration: number;
  rangeLabel: string;
  durationLabel: string;
  suggestedTimeBlock: string;
}

export function formatSlotDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `${h}h${String(m).padStart(2, '0')}`;
  if (h > 0) return `${h}h`;
  return `${m} min`;
}

export function computeFreeSlots(
  occupied: TimeInterval[],
  minGapMinutes = 45,
  windowStart = DAY_START_MIN,
  windowEnd = DAY_END_MIN
): FreeSlot[] {
  if (windowEnd - windowStart < minGapMinutes) return [];

  const clipped = occupied
    .map((iv) => ({
      start: Math.max(windowStart, iv.start),
      end: Math.min(windowEnd, iv.end),
    }))
    .filter((iv) => iv.end > iv.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: TimeInterval[] = [];
  for (const iv of clipped) {
    const last = merged[merged.length - 1];
    if (!last || iv.start > last.end) {
      merged.push({ ...iv });
    } else if (iv.end > last.end) {
      last.end = iv.end;
    }
  }

  const rawGaps: TimeInterval[] = [];
  let cursor = windowStart;
  for (const iv of merged) {
    if (iv.start > cursor) {
      rawGaps.push({ start: cursor, end: iv.start });
    }
    if (iv.end > cursor) cursor = iv.end;
  }
  if (windowEnd > cursor) {
    rawGaps.push({ start: cursor, end: windowEnd });
  }

  return rawGaps
    .filter((g) => g.end - g.start >= minGapMinutes)
    .map((g) => {
      const duration = g.end - g.start;
      const suggestedDur = Math.min(DEFAULT_TASK_DURATION_MIN, duration);
      const suggestedEnd = g.start + suggestedDur;
      return {
        start: g.start,
        end: g.end,
        duration,
        rangeLabel: `${formatMinutesAsTime(g.start)} – ${formatMinutesAsTime(g.end)}`,
        durationLabel: formatSlotDuration(duration),
        suggestedTimeBlock: `${formatMinutesAsTime(g.start)} - ${formatMinutesAsTime(suggestedEnd)}`,
      };
    });
}

export function computeOverdueTaskRollovers(
  tasks: Task[],
  todayKey: string,
  nowMinutes?: number,
  nowIso: string = new Date().toISOString(),
  extraOccupied: TimeInterval[] = []
): Task[] {
  const existingIds = new Set(tasks.map((t) => t.id));
  const overdue = tasks
    .filter((t) => {
      if (
        !t.date ||
        !/^\d{4}-\d{2}-\d{2}$/.test(t.date) ||
        t.date >= todayKey ||
        t.completed ||
        t.category === 'Idées'
      ) {
        return false;
      }
      // Do not roll over DS revision if exam has passed or today already has that revision
      const dsMatch = t.id.match(/^ds-rev-(\d{4}-\d{2}-\d{2})-(.+)-\d{4}-\d{2}-\d{2}$/);
      if (dsMatch) {
        const [, examDate, examSlug] = dsMatch;
        if (todayKey >= examDate || existingIds.has(`ds-rev-${examDate}-${examSlug}-${todayKey}`)) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      const pr = priorityRank(a.priority) - priorityRank(b.priority);
      if (pr !== 0) return pr;
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (a.time_block || '').localeCompare(b.time_block || '');
    });

  if (overdue.length === 0) return [];

  const occupied: TimeInterval[] = [...extraOccupied];
  for (const t of tasks) {
    if (t.date !== todayKey || t.completed || t.category === 'Idées') continue;
    const iv = parseTimeBlockInterval(t.time_block);
    if (iv) occupied.push({ start: iv.start, end: iv.end });
  }

  const updates: Task[] = [];
  for (const task of overdue) {
    const orig = parseTimeBlockInterval(task.time_block);
    const duration = orig ? orig.duration : DEFAULT_TASK_DURATION_MIN;
    const slot = findMostAvailableSlot(occupied, duration, nowMinutes);

    if (slot) {
      occupied.push({ start: slot.start, end: slot.end });
    }

    updates.push({
      ...task,
      date: todayKey,
      time_block: slot ? slot.formatted : '',
      status: 'scheduled',
      updated_at: nowIso,
    });
  }

  return updates;
}

function slugifySubject(input: string): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'ds'
  );
}

function diffDaysKeys(fromKey: string, toKey: string): number {
  const d1 = parseDateKey(fromKey).getTime();
  const d2 = parseDateKey(toKey).getTime();
  return Math.round((d2 - d1) / (24 * 60 * 60 * 1000));
}

export function computeDsRevisionTasks(
  tasks: Task[],
  scheduleEvents: ScheduleEvent[],
  todayKey: string,
  nowMinutes?: number,
  nowIso: string = new Date().toISOString()
): Task[] {
  const dsList: Array<{
    examDate: string;
    subject: string;
    slug: string;
    timeBlock: string;
    location: string;
  }> = [];
  const dsSeen = new Set<string>();

  for (const ev of scheduleEvents) {
    if (ev.cancelled || ev.course_type !== 'DS') continue;
    if (!ev.date || ev.date <= todayKey) continue;
    const subject = (ev.subject || ev.title || 'Partiel').trim();
    const slug = slugifySubject(subject);
    const key = `${ev.date}:${slug}`;
    if (dsSeen.has(key)) continue;
    dsSeen.add(key);
    dsList.push({
      examDate: ev.date,
      subject,
      slug,
      timeBlock: ev.time_block || '',
      location: ev.location || '',
    });
  }

  if (dsList.length === 0) return [];

  const existingIds = new Set(tasks.map((t) => t.id));
  const occupiedByDate = new Map<string, TimeInterval[]>();
  const addOccupied = (dateKey: string, iv: TimeInterval) => {
    const list = occupiedByDate.get(dateKey) ?? [];
    list.push(iv);
    occupiedByDate.set(dateKey, list);
  };

  for (const t of tasks) {
    if (!t.date || t.completed || t.category === 'Idées') continue;
    const iv = parseTimeBlockInterval(t.time_block);
    if (iv) addOccupied(t.date, { start: iv.start, end: iv.end });
  }
  for (const ev of scheduleEvents) {
    if (ev.cancelled || !ev.date) continue;
    const iv = parseTimeBlockInterval(ev.time_block);
    if (iv) addOccupied(ev.date, { start: iv.start, end: iv.end });
  }

  const created: Task[] = [];
  for (const ds of dsList) {
    const rawStart = addDays(ds.examDate, -14);
    const startDay = rawStart < todayKey ? todayKey : rawStart;
    const endDay = addDays(ds.examDate, -1);

    let cursor = startDay;
    while (cursor <= endDay) {
      const taskId = `ds-rev-${ds.examDate}-${ds.slug}-${cursor}`;
      if (!existingIds.has(taskId)) {
        const occ = occupiedByDate.get(cursor) ?? [];
        const slot = findMostAvailableSlot(
          occ,
          DEFAULT_TASK_DURATION_MIN,
          cursor === todayKey ? nowMinutes : undefined
        );
        if (slot) {
          addOccupied(cursor, { start: slot.start, end: slot.end });
        }
        const daysLeft = diffDaysKeys(cursor, ds.examDate);
        created.push({
          id: taskId,
          title: `Révisions DS : ${ds.subject} (J-${daysLeft})`,
          date: cursor,
          time_block: slot ? slot.formatted : '',
          priority: 'high',
          category: 'Études',
          status: 'scheduled',
          completed: false,
          notes: `Partiel le ${ds.examDate}${ds.timeBlock ? ` (${ds.timeBlock})` : ''}${ds.location ? ` · ${ds.location}` : ''}`,
          created_at: nowIso,
          updated_at: nowIso,
        });
        existingIds.add(taskId);
      }
      cursor = addDays(cursor, 1);
    }
  }

  return created;
}
