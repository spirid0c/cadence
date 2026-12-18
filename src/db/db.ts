import Dexie, { type Table } from 'dexie';
import type {
  AgentAction,
  Goal,
  HealthCheckin,
  ScheduleEvent,
  SyncQueueItem,
  Task,
  Workout,
} from '../types';

export class CadenceDB extends Dexie {
  tasks!: Table<Task, string>;
  workouts!: Table<Workout, string>;
  goals!: Table<Goal, string>;
  healthCheckins!: Table<HealthCheckin, string>;
  agentActions!: Table<AgentAction, string>;
  scheduleEvents!: Table<ScheduleEvent, string>;
  syncQueue!: Table<SyncQueueItem, string>;

  constructor() {
    super('CadenceDB');
    this.version(1).stores({
      tasks: 'id, date, category, completed, goal_id, updated_at',
      workouts: 'id, date, started_at, finished_at, updated_at',
      goals: 'id, status, category, updated_at',
      healthCheckins: 'id, &date, updated_at',
      agentActions: 'id, status, created_at',
      syncQueue: 'id, sheet, timestamp',
    });
    this.version(2).stores({
      tasks: 'id, date, category, completed, goal_id, updated_at',
      workouts: 'id, date, started_at, finished_at, updated_at',
      goals: 'id, status, category, updated_at',
      healthCheckins: 'id, &date, updated_at',
      agentActions: 'id, status, created_at',
      scheduleEvents: 'id, date',
      syncQueue: 'id, sheet, timestamp',
    });
  }
}

export const db = new CadenceDB();
