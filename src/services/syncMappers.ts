import type {
  AgentAction,
  AgentActionStatus,
  Goal,
  GoalStatus,
  HealthCheckin,
  SheetName,
  Task,
  TaskCategory,
  TaskPriority,
  Workout,
  WorkoutExercise,
} from '../types';
import { formatTimeBlock } from '../utils/date';

function toStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val);
}

function toOptStr(val: unknown): string | undefined {
  const s = toStr(val).trim();
  return s ? s : undefined;
}

function toBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  const s = String(val ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return ['true', 'oui', 'vrai', 'fait', 'faite', 'done', 'x', '1'].includes(s);
}

function normalizeTaskCategory(val: unknown): TaskCategory {
  const raw = toStr(val).trim();
  const s = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (s.includes('etud')) return 'Études';
  if (s.includes('carri') || s.includes('projet')) return 'Carrière';
  if (s.includes('admin') || s.includes('financ')) return 'Admin & Finances';
  if (s.includes('idee')) return 'Idées';
  if (s.includes('sport')) return 'Sport';
  return 'Perso';
}

function normalizeTaskPriority(val: unknown): TaskPriority {
  const s = toStr(val)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (['high', 'haute', 'haut', 'urgente', 'urgent', 'elevee'].includes(s)) return 'high';
  if (['low', 'basse', 'bas', 'faible'].includes(s)) return 'low';
  return 'medium';
}

function toNum(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function toOptNum(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function toDateStr(val: unknown): string {
  const s = toStr(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return s.slice(0, 10);
  }
  return s;
}

export function serializeRecord(
  sheet: SheetName,
  record: Record<string, unknown>
): Record<string, unknown> {
  if (sheet === 'Workouts') {
    const { exercises, ...rest } = record;
    return {
      ...rest,
      exercises_json: JSON.stringify(exercises ?? []),
    };
  }
  return { ...record };
}

export function deserializeRecord(
  sheet: SheetName,
  row: Record<string, unknown>
): Task | Workout | Goal | HealthCheckin | AgentAction | null {
  const id = toStr(row.id).trim();
  if (!id) return null;

  switch (sheet) {
    case 'Tasks': {
      const validCat = normalizeTaskCategory(row.category);
      const validPrio = normalizeTaskPriority(row.priority);

      const parsedDate = toDateStr(row.date);
      const isCompleted = toBool(row.completed);

      const task: Task = {
        id,
        title: toStr(row.title),
        date: parsedDate,
        time_block: formatTimeBlock(toStr(row.time_block)),
        priority: validPrio,
        category: validCat,
        status: isCompleted ? 'done' : !parsedDate ? 'inbox' : 'scheduled',
        goal_id: toOptStr(row.goal_id),
        completed: isCompleted,
        completed_at: toOptStr(row.completed_at),
        notes: toOptStr(row.notes),
        created_at: toStr(row.created_at) || new Date().toISOString(),
        updated_at: toStr(row.updated_at) || new Date().toISOString(),
      };
      return task;
    }

    case 'Workouts': {
      let exercises: WorkoutExercise[] = [];
      const rawJson = row.exercises_json ?? row.exercises;
      if (Array.isArray(rawJson)) {
        exercises = rawJson as WorkoutExercise[];
      } else if (typeof rawJson === 'string' && rawJson.trim()) {
        try {
          const parsed = JSON.parse(rawJson);
          if (Array.isArray(parsed)) exercises = parsed as WorkoutExercise[];
        } catch {
          exercises = [];
        }
      }

      const workout: Workout = {
        id,
        date: toDateStr(row.date),
        title: toStr(row.title) || 'Séance',
        template_id: toOptStr(row.template_id),
        started_at: toStr(row.started_at) || new Date().toISOString(),
        finished_at: toOptStr(row.finished_at),
        duration_sec:
          row.duration_sec !== undefined && row.duration_sec !== ''
            ? toNum(row.duration_sec, 0)
            : undefined,
        exercises,
        notes: toOptStr(row.notes),
        updated_at: toStr(row.updated_at) || new Date().toISOString(),
      };
      return workout;
    }

    case 'Goals': {
      const status = toStr(row.status) as GoalStatus;
      const validStatus: GoalStatus = ['active', 'completed', 'paused'].includes(status)
        ? status
        : 'active';

      const goal: Goal = {
        id,
        title: toStr(row.title),
        category: toStr(row.category) || 'Perso',
        current_value: toNum(row.current_value, 0),
        target_value: toNum(row.target_value, 1),
        unit: toStr(row.unit),
        deadline: toOptStr(row.deadline) ? toDateStr(row.deadline) : undefined,
        status: validStatus,
        updated_at: toStr(row.updated_at) || new Date().toISOString(),
      };
      return goal;
    }

    case 'HealthCheckins': {
      const checkin: HealthCheckin = {
        id,
        date: toDateStr(row.date),
        sleep_hours: toOptNum(row.sleep_hours),
        steps: toOptNum(row.steps),
        status_tag: toStr(row.status_tag),
        energy_score: toOptNum(row.energy_score),
        notes: toStr(row.notes),
        updated_at: toStr(row.updated_at) || new Date().toISOString(),
      };
      return checkin;
    }

    case 'AgentActions': {
      const status = toStr(row.status) as AgentActionStatus;
      const validStatus: AgentActionStatus = [
        'pending',
        'approved',
        'rejected',
        'executed',
      ].includes(status)
        ? status
        : 'pending';

      const action: AgentAction = {
        id,
        type: toStr(row.type),
        title: toStr(row.title),
        payload_json: toStr(row.payload_json),
        scheduled_at: toOptStr(row.scheduled_at),
        status: validStatus,
        created_at: toStr(row.created_at) || new Date().toISOString(),
        resolved_at: toOptStr(row.resolved_at),
      };
      return action;
    }
  }
}
