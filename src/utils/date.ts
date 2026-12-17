export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(dateKey: string, delta: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

export function getWeekStartMonday(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toDateKey(d);
}

export function getWeekDays(anchorDateKey: string): string[] {
  const monday = getWeekStartMonday(anchorDateKey);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function getLastNDays(n: number, endDateKey: string = toDateKey()): string[] {
  const list: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    list.push(addDays(endDateKey, -i));
  }
  return list;
}

const SHORT_DAY_NAMES = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const FULL_DAY_NAMES = [
  'Dimanche',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
];
const SHORT_MONTHS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

export function formatDayShort(dateKey: string): { label: string; dayNum: number } {
  const d = parseDateKey(dateKey);
  return {
    label: SHORT_DAY_NAMES[d.getDay()],
    dayNum: d.getDate(),
  };
}

export function formatDayFull(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return `${FULL_DAY_NAMES[d.getDay()]} ${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
}

export function formatShortDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
}

export function formatWeekRange(mondayKey: string): string {
  const sundayKey = addDays(mondayKey, 6);
  const start = parseDateKey(mondayKey);
  const end = parseDateKey(sundayKey);
  if (start.getMonth() === end.getMonth()) {
    return `${start.getDate()} – ${end.getDate()} ${SHORT_MONTHS[end.getMonth()]}`;
  }
  return `${start.getDate()} ${SHORT_MONTHS[start.getMonth()]} – ${end.getDate()} ${SHORT_MONTHS[end.getMonth()]}`;
}

export function formatDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}h${String(m).padStart(2, '0')}`;
  }
  if (m > 0) {
    return `${m}m${String(s).padStart(2, '0')}`;
  }
  return `${s}s`;
}

export function formatTimer(totalSec: number): string {
  const safe = Math.max(0, Math.ceil(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatTimeBlock(value?: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^1899-12-/.test(trimmed)) {
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime())) {
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${hh}:${mm}`;
    }
  }
  return trimmed;
}

export function parseTimeBlockMinutes(timeBlock?: string): number {
  const normalized = formatTimeBlock(timeBlock);
  if (!normalized) return 9999;
  const match = normalized.match(/(\d{1,2})\s*[:hH]\s*(\d{2})?/);
  if (!match) return 9999;
  const h = Number(match[1]);
  const m = Number(match[2] ?? 0);
  if (Number.isNaN(h) || Number.isNaN(m)) return 9999;
  return h * 60 + m;
}
