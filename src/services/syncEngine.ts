import { db } from '../db/db';
import type {
  AgentAction,
  Goal,
  HealthCheckin,
  ScheduleEvent,
  SheetName,
  SyncQueueItem,
  Task,
  Workout,
  WorkoutTemplate,
} from '../types';
import {
  getApiConfig,
  getLastSyncAt,
  setLastSyncAt,
} from './config';
import { deserializeRecord, serializeRecord } from './syncMappers';
import { loadTemplates, saveTemplates } from './templates';
import { toDateKey } from '../utils/date';
import {
  computeDsRevisionTasks,
  computeOverdueTaskRollovers,
  parseTimeBlockInterval,
  type TimeInterval,
} from '../utils/taskRollover';

export interface SyncRuntimeState {
  isOnline: boolean;
  isConfigured: boolean;
  isSyncing: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
}

type Listener = (state: SyncRuntimeState) => void;

const listeners = new Set<Listener>();

let runtimeState: SyncRuntimeState = {
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isConfigured: Boolean(getApiConfig().url),
  isSyncing: false,
  lastSyncAt: getLastSyncAt(),
  lastError: null,
};

function notify(): void {
  const snapshot = { ...runtimeState };
  listeners.forEach((fn) => fn(snapshot));
}

export function getSyncRuntimeState(): SyncRuntimeState {
  return {
    ...runtimeState,
    isConfigured: Boolean(getApiConfig().url),
  };
}

export function refreshConfigState(): void {
  runtimeState = {
    ...runtimeState,
    isConfigured: Boolean(getApiConfig().url),
  };
  notify();
}

export function subscribeSyncStatus(listener: Listener): () => void {
  listeners.add(listener);
  listener(getSyncRuntimeState());
  return () => {
    listeners.delete(listener);
  };
}

async function enqueueOp(
  sheet: SheetName,
  op: 'upsert' | 'delete',
  entityId: string,
  record: Record<string, unknown>
): Promise<void> {
  const item: SyncQueueItem = {
    id: `${sheet}:${entityId}`,
    sheet,
    op,
    data: op === 'delete' ? { id: entityId } : serializeRecord(sheet, record),
    timestamp: new Date().toISOString(),
  };
  await db.syncQueue.put(item);
}

// --- CRUD Helpers (Offline-first: IndexedDB + SyncQueue) ---

export async function saveTask(task: Task): Promise<void> {
  const cleanDate = task.date.trim();
  const updated: Task = {
    ...task,
    date: cleanDate,
    status: task.completed ? 'done' : cleanDate ? 'scheduled' : 'inbox',
    updated_at: new Date().toISOString(),
  };
  await db.tasks.put(updated);
  await enqueueOp('Tasks', 'upsert', updated.id, updated as unknown as Record<string, unknown>);
}

export async function toggleTask(task: Task): Promise<Task> {
  const nextCompleted = !task.completed;
  const nowIso = new Date().toISOString();
  const cleanDate = task.date.trim();
  const updated: Task = {
    ...task,
    completed: nextCompleted,
    status: nextCompleted ? 'done' : cleanDate ? 'scheduled' : 'inbox',
    completed_at: nextCompleted ? nowIso : undefined,
    updated_at: nowIso,
  };
  await db.tasks.put(updated);
  await enqueueOp('Tasks', 'upsert', updated.id, updated as unknown as Record<string, unknown>);
  return updated;
}

export async function deleteTask(id: string): Promise<void> {
  await db.tasks.delete(id);
  await enqueueOp('Tasks', 'delete', id, { id });
}

export async function rolloverOverdueTasks(): Promise<Task[]> {
  const allTasks = await db.tasks.toArray();
  const allSchedule = await db.scheduleEvents.toArray();
  const now = new Date();
  const todayKey = toDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowIso = now.toISOString();

  const classIntervals: TimeInterval[] = [];
  for (const ev of allSchedule) {
    if (ev.date !== todayKey || ev.cancelled) continue;
    const iv = parseTimeBlockInterval(ev.time_block);
    if (iv) classIntervals.push({ start: iv.start, end: iv.end });
  }

  const updates = computeOverdueTaskRollovers(
    allTasks,
    todayKey,
    nowMinutes,
    nowIso,
    classIntervals
  );

  for (const task of updates) {
    await db.tasks.put(task);
    await enqueueOp('Tasks', 'upsert', task.id, task as unknown as Record<string, unknown>);
  }

  const mergedTasks = updates.length > 0 ? await db.tasks.toArray() : allTasks;
  const dsRevisions = computeDsRevisionTasks(
    mergedTasks,
    allSchedule,
    todayKey,
    nowMinutes,
    nowIso
  );
  for (const rev of dsRevisions) {
    await db.tasks.put(rev);
    await enqueueOp('Tasks', 'upsert', rev.id, rev as unknown as Record<string, unknown>);
  }

  return updates;
}

export async function saveWorkout(workout: Workout): Promise<void> {
  const updated: Workout = {
    ...workout,
    updated_at: new Date().toISOString(),
  };
  await db.workouts.put(updated);
  await enqueueOp(
    'Workouts',
    'upsert',
    updated.id,
    updated as unknown as Record<string, unknown>
  );
}

export async function deleteWorkout(id: string): Promise<void> {
  await db.workouts.delete(id);
  await enqueueOp('Workouts', 'delete', id, { id });
}

export async function saveGoal(goal: Goal): Promise<void> {
  const updated: Goal = {
    ...goal,
    updated_at: new Date().toISOString(),
  };
  await db.goals.put(updated);
  await enqueueOp('Goals', 'upsert', updated.id, updated as unknown as Record<string, unknown>);
}

export async function updateGoalValue(goal: Goal, nextValue: number): Promise<void> {
  const clamped = Math.max(0, Math.round(nextValue * 10) / 10);
  const nextStatus =
    clamped >= goal.target_value && goal.status === 'active'
      ? 'completed'
      : clamped < goal.target_value && goal.status === 'completed'
        ? 'active'
        : goal.status;
  await saveGoal({
    ...goal,
    current_value: clamped,
    status: nextStatus,
  });
}

export async function deleteGoal(id: string): Promise<void> {
  await db.goals.delete(id);
  await enqueueOp('Goals', 'delete', id, { id });
}

export async function saveHealthCheckin(checkin: HealthCheckin): Promise<void> {
  const updated: HealthCheckin = {
    ...checkin,
    updated_at: new Date().toISOString(),
  };
  await db.healthCheckins.put(updated);
  await enqueueOp(
    'HealthCheckins',
    'upsert',
    updated.id,
    updated as unknown as Record<string, unknown>
  );
}

export async function resolveAgentAction(
  id: string,
  status: 'approved' | 'rejected'
): Promise<void> {
  const existing = await db.agentActions.get(id);
  if (!existing) return;
  const updated: AgentAction = {
    ...existing,
    status,
    resolved_at: new Date().toISOString(),
  };
  await db.agentActions.put(updated);
  await enqueueOp(
    'AgentActions',
    'upsert',
    updated.id,
    updated as unknown as Record<string, unknown>
  );
}

export async function clearSyncQueue(): Promise<void> {
  await db.syncQueue.clear();
}

// --- Network Sync Engine ---

function buildUrlWithQuery(baseUrl: string, params: Record<string, string>): string {
  const sep = baseUrl.includes('?') ? '&' : '?';
  const query = new URLSearchParams(params).toString();
  return `${baseUrl}${sep}${query}`;
}

export async function syncNow(manual = false): Promise<{ ok: boolean; message: string }> {
  const cfg = getApiConfig();
  runtimeState.isConfigured = Boolean(cfg.url);

  if (runtimeState.isSyncing) {
    return { ok: false, message: 'Synchronisation déjà en cours.' };
  }

  if (!navigator.onLine) {
    runtimeState.isOnline = false;
    const msg = 'Appareil hors ligne — modifications conservées localement.';
    if (manual) runtimeState.lastError = msg;
    notify();
    return { ok: false, message: msg };
  }

  if (!cfg.url) {
    const msg = 'Mode Démo locale (aucune URL Apps Script configurée).';
    if (manual) runtimeState.lastError = msg;
    notify();
    return { ok: false, message: msg };
  }

  runtimeState = {
    ...runtimeState,
    isOnline: true,
    isSyncing: true,
    lastError: null,
  };
  notify();

  try {
    // 1. Snapshot pending queue
    const pendingSnapshot = await db.syncQueue.orderBy('timestamp').toArray();

    // 2. Push pending batch if any (text/plain avoids GAS CORS preflight)
    if (pendingSnapshot.length > 0) {
      const postRes = await fetch(cfg.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        redirect: 'follow',
        body: JSON.stringify({
          token: cfg.token,
          operations: pendingSnapshot,
        }),
      });

      if (!postRes.ok) {
        throw new Error(`Erreur HTTP POST (${postRes.status})`);
      }

      const postJson = (await postRes.json()) as { ok?: boolean; error?: string };
      if (!postJson.ok) {
        throw new Error(postJson.error || 'Échec lors de l’envoi vers Google Sheets.');
      }

      // Delete only items whose timestamp still matches the pushed snapshot
      await db.transaction('rw', db.syncQueue, async () => {
        for (const sent of pendingSnapshot) {
          const current = await db.syncQueue.get(sent.id);
          if (current && current.timestamp === sent.timestamp) {
            await db.syncQueue.delete(sent.id);
          }
        }
      });
    }

    // 3. Pull latest state from Google Sheets
    const bootstrapUrl = buildUrlWithQuery(cfg.url, {
      action: 'bootstrap',
      token: cfg.token,
    });
    const getRes = await fetch(bootstrapUrl, {
      method: 'GET',
      redirect: 'follow',
    });

    if (!getRes.ok) {
      throw new Error(`Erreur HTTP GET (${getRes.status})`);
    }

    const getJson = (await getRes.json()) as {
      ok?: boolean;
      error?: string;
      data?: Partial<Record<SheetName, Record<string, unknown>[]>>;
      scheduleEvents?: ScheduleEvent[];
    };

    if (!getJson.ok || !getJson.data) {
      throw new Error(getJson.error || 'Réponse bootstrap invalide.');
    }

    const data = getJson.data;
    const remoteSchedule = Array.isArray(getJson.scheduleEvents)
      ? getJson.scheduleEvents.filter((ev) => ev && typeof ev.id === 'string' && typeof ev.date === 'string')
      : null;

    await db.transaction(
      'rw',
      [
        db.tasks,
        db.workouts,
        db.goals,
        db.healthCheckins,
        db.agentActions,
        db.scheduleEvents,
        db.syncQueue,
      ],
      async () => {
        const remainingQueue = await db.syncQueue.toArray();
        const dirtyKeys = new Set(remainingQueue.map((item) => item.id));

        const mergeSheet = async <T extends { id: string }>(
          sheet: SheetName,
          table: {
            toArray: () => Promise<T[]>;
            clear: () => Promise<void>;
            bulkPut: (rows: T[]) => Promise<unknown>;
          }
        ) => {
          const rows = data[sheet];
          if (!Array.isArray(rows)) return;

          const currentLocal = await table.toArray();
          const dirtyLocalRows = currentLocal.filter((r) => dirtyKeys.has(`${sheet}:${r.id}`));
          const dirtyMap = new Map(dirtyLocalRows.map((r) => [r.id, r]));

          const remoteMapped = rows
            .map((raw) => deserializeRecord(sheet, raw) as T | null)
            .filter((r): r is T => Boolean(r));

          const merged = remoteMapped.filter(
            (r) => !dirtyKeys.has(`${sheet}:${r.id}`)
          );

          // Keep locally created/edited items that haven't been flushed yet
          for (const item of remainingQueue) {
            if (item.sheet !== sheet || item.op === 'delete') continue;
            const entityId = item.id.split(':').slice(1).join(':');
            const localDirty = dirtyMap.get(entityId);
            if (localDirty) {
              merged.push(localDirty);
            }
          }

          await table.clear();
          if (merged.length > 0) {
            await table.bulkPut(merged);
          }
        };

        await mergeSheet<Task>('Tasks', db.tasks);
        await mergeSheet<Workout>('Workouts', db.workouts);
        await mergeSheet<Goal>('Goals', db.goals);
        await mergeSheet<HealthCheckin>('HealthCheckins', db.healthCheckins);
        await mergeSheet<AgentAction>('AgentActions', db.agentActions);

        if (remoteSchedule) {
          await db.scheduleEvents.clear();
          if (remoteSchedule.length > 0) {
            await db.scheduleEvents.bulkPut(remoteSchedule);
          }
        }
      }
    );

    await rolloverOverdueTasks();

    const nowIso = new Date().toISOString();
    setLastSyncAt(nowIso);
    runtimeState = {
      ...runtimeState,
      isSyncing: false,
      lastSyncAt: nowIso,
      lastError: null,
    };
    notify();
    return { ok: true, message: 'Synchronisation réussie.' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur réseau lors de la synchro.';
    runtimeState = {
      ...runtimeState,
      isSyncing: false,
      lastError: message,
    };
    notify();
    return { ok: false, message };
  }
}

export async function testConnection(
  url: string,
  token: string
): Promise<{ ok: boolean; message: string }> {
  const cleanUrl = url.trim();
  if (!cleanUrl) {
    return { ok: false, message: 'Renseigne d’abord l’URL Apps Script.' };
  }
  if (!navigator.onLine) {
    return { ok: false, message: 'Appareil hors ligne.' };
  }
  try {
    const pingUrl = buildUrlWithQuery(cleanUrl, {
      action: 'ping',
      token: token.trim(),
    });
    const res = await fetch(pingUrl, { method: 'GET', redirect: 'follow' });
    if (!res.ok) {
      return { ok: false, message: `Erreur HTTP ${res.status}` };
    }
    const json = (await res.json()) as { ok?: boolean; error?: string; service?: string };
    if (!json.ok) {
      return { ok: false, message: json.error || 'Token invalide ou accès refusé.' };
    }
    return {
      ok: true,
      message: `Connexion validée (${json.service || 'Google Apps Script'}).`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Impossible de joindre l’API.',
    };
  }
}

export async function exportBackupJson(): Promise<string> {
  const [tasks, workouts, goals, healthCheckins, agentActions, syncQueue] =
    await Promise.all([
      db.tasks.toArray(),
      db.workouts.toArray(),
      db.goals.toArray(),
      db.healthCheckins.toArray(),
      db.agentActions.toArray(),
      db.syncQueue.toArray(),
    ]);

  return JSON.stringify(
    {
      version: 1,
      exported_at: new Date().toISOString(),
      data: {
        tasks,
        workouts,
        goals,
        healthCheckins,
        agentActions,
        syncQueue,
        templates: loadTemplates(),
      },
    },
    null,
    2
  );
}

export async function importBackupJson(raw: string): Promise<{ ok: boolean; message: string }> {
  try {
    const parsed = JSON.parse(raw) as {
      data?: {
        tasks?: Task[];
        workouts?: Workout[];
        goals?: Goal[];
        healthCheckins?: HealthCheckin[];
        agentActions?: AgentAction[];
        syncQueue?: SyncQueueItem[];
        templates?: WorkoutTemplate[];
      };
    };

    if (!parsed || !parsed.data) {
      return { ok: false, message: 'Format de backup JSON invalide.' };
    }

    const d = parsed.data;
    await db.transaction(
      'rw',
      [db.tasks, db.workouts, db.goals, db.healthCheckins, db.agentActions, db.syncQueue],
      async () => {
        if (Array.isArray(d.tasks)) {
          await db.tasks.clear();
          await db.tasks.bulkPut(d.tasks);
        }
        if (Array.isArray(d.workouts)) {
          await db.workouts.clear();
          await db.workouts.bulkPut(d.workouts);
        }
        if (Array.isArray(d.goals)) {
          await db.goals.clear();
          await db.goals.bulkPut(d.goals);
        }
        if (Array.isArray(d.healthCheckins)) {
          await db.healthCheckins.clear();
          await db.healthCheckins.bulkPut(d.healthCheckins);
        }
        if (Array.isArray(d.agentActions)) {
          await db.agentActions.clear();
          await db.agentActions.bulkPut(d.agentActions);
        }
        if (Array.isArray(d.syncQueue)) {
          await db.syncQueue.clear();
          await db.syncQueue.bulkPut(d.syncQueue);
        }
      }
    );

    if (Array.isArray(d.templates) && d.templates.length > 0) {
      saveTemplates(d.templates);
    }

    return { ok: true, message: 'Backup importé avec succès.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Erreur lors de la lecture du JSON.',
    };
  }
}

export function initAutoSync(): () => void {
  const handleOnline = () => {
    runtimeState = { ...runtimeState, isOnline: true };
    notify();
    if (getApiConfig().url) {
      void syncNow(false);
    }
  };

  const handleOffline = () => {
    runtimeState = { ...runtimeState, isOnline: false };
    notify();
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  if (navigator.onLine && getApiConfig().url) {
    void syncNow(false);
  }

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}
