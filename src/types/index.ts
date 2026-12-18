export type TaskCategory =
  | 'Études'
  | 'Carrière'
  | 'Admin & Finances'
  | 'Perso'
  | 'Sport'
  | 'Idées';
export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskStatus = 'inbox' | 'scheduled' | 'done';

export interface Task {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD (local) or '' for unscheduled ideas / inbox
  time_block: string; // ex: "09:00 - 10:30"
  priority: TaskPriority;
  category: TaskCategory;
  status?: TaskStatus;
  goal_id?: string;
  completed: boolean;
  completed_at?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface WorkoutSet {
  id: string;
  weight_kg: number | null;
  reps: number | null;
  completed: boolean;
  completed_at?: string;
}

export interface WorkoutExercise {
  id: string;
  name: string;
  repRange?: string;
  restSeconds?: number;
  instructions?: string;
  progressionGoal?: string;
  sets: WorkoutSet[];
}

export interface Workout {
  id: string;
  date: string; // YYYY-MM-DD (local)
  title: string;
  template_id?: string;
  started_at: string;
  finished_at?: string;
  duration_sec?: number;
  exercises: WorkoutExercise[];
  notes?: string;
  updated_at: string;
}

export interface WorkoutTemplateExercise {
  name: string;
  defaultSets: number;
  repRange?: string;
  restSeconds?: number;
  instructions?: string;
  progressionGoal?: string;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  dayLabel?: string;
  durationLabel?: string;
  notes?: string;
  exercises: WorkoutTemplateExercise[];
}

export type GoalStatus = 'active' | 'completed' | 'paused';

export interface Goal {
  id: string;
  title: string;
  category: TaskCategory | string;
  current_value: number;
  target_value: number;
  unit: string;
  deadline?: string;
  status: GoalStatus;
  updated_at: string;
}

// V2 Ready: Check-ins bien-être & Apple Santé
export interface HealthCheckin {
  id: string;
  date: string; // YYYY-MM-DD
  sleep_hours: number | null;
  steps: number | null;
  status_tag: string;
  energy_score: number | null;
  notes: string;
  updated_at: string;
}

// V3 Ready: Validations d'actions d'agent IA
export type AgentActionStatus = 'pending' | 'approved' | 'rejected' | 'executed';

export interface AgentAction {
  id: string;
  type: string;
  title: string;
  payload_json: string;
  scheduled_at?: string;
  status: AgentActionStatus;
  created_at: string;
  resolved_at?: string;
}

export type SheetName = 'Tasks' | 'Workouts' | 'Goals' | 'HealthCheckins' | 'AgentActions';

export interface SyncQueueItem {
  id: string; // `${sheet}:${entityId}` for coalescing
  sheet: SheetName;
  op: 'upsert' | 'delete';
  data: Record<string, unknown>;
  timestamp: string;
}

export interface SyncStatusState {
  isOnline: boolean;
  isConfigured: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncAt: string | null;
  lastError: string | null;
}

export interface ScheduleEvent {
  id: string;
  date: string; // YYYY-MM-DD (Europe/Paris)
  start: string; // HH:mm
  end: string; // HH:mm
  time_block: string; // "HH:mm - HH:mm"
  title: string;
  subject?: string;
  course_type?: string; // CM, TD, TP, DS...
  location?: string;
  teacher?: string;
  cancelled?: boolean;
}

export type TabId = 'today' | 'sport' | 'health' | 'evolution';
