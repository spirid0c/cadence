import { db } from '../db/db';
import { setActiveWorkoutId } from '../services/config';
import { DEFAULT_TEMPLATES, resetTemplatesToDefault } from '../services/templates';
import type {
  Goal,
  Task,
  TaskCategory,
  TaskPriority,
  Workout,
  WorkoutExercise,
} from '../types';
import { addDays, toDateKey } from '../utils/date';
import { generateId } from '../utils/id';

const REAL_SEED_FLAG_KEY = 'cadence_real_seed_v1';
const LEGACY_DEMO_FLAG_KEY = 'cadence_seeded_v1';

export function buildRealSeedData(): {
  goals: Goal[];
  tasks: Task[];
  workouts: Workout[];
} {
  const today = toDateKey();
  const nowIso = new Date().toISOString();

  // 1. Dettes à rembourser (stockées dans Goals, catégorie "Dettes")
  const goals: Goal[] = [
    {
      id: 'debt-stella',
      title: 'Stella (787 € + 20 € sac piscine papa)',
      category: 'Dettes',
      current_value: 0,
      target_value: 807,
      unit: '€',
      status: 'active',
      updated_at: nowIso,
    },
    {
      id: 'debt-maman',
      title: 'Maman (téléphone)',
      category: 'Dettes',
      current_value: 0,
      target_value: 620,
      unit: '€',
      status: 'active',
      updated_at: nowIso,
    },
    {
      id: 'debt-didi',
      title: 'Didi (raclette)',
      category: 'Dettes',
      current_value: 0,
      target_value: 36,
      unit: '€',
      status: 'active',
      updated_at: nowIso,
    },
  ];

  // 2. Mes vraies tâches (16 tâches todo) + Boîte à idées (12 idées)
  const makeTask = (
    id: string,
    title: string,
    category: TaskCategory,
    priority: TaskPriority,
    date: string = today
  ): Task => ({
    id,
    title,
    date,
    time_block: '',
    priority,
    category,
    completed: false,
    created_at: nowIso,
    updated_at: nowIso,
  });

  const realTasks: Task[] = [
    // Études
    makeTask(
      'task-etudes-1',
      "Envoyer le compte rendu d'ESE Info Python (antenne GRAVES)",
      'Études',
      'high'
    ),
    makeTask(
      'task-etudes-2',
      "Mail à Bouter pour Uppsala à propos de l'agreement avec l'Université de Bordeaux",
      'Études',
      'high'
    ),
    makeTask(
      'task-etudes-3',
      "Envoyer des mails aux masters auxquels je suis censé être inéligible (ECTS) pour confirmer si c'est vraiment mort",
      'Études',
      'high'
    ),
    makeTask('task-etudes-4', 'Révisions de Maths', 'Études', 'medium'),
    makeTask('task-etudes-5', 'Aller au CMI', 'Études', 'medium'),

    // Carrière
    makeTask('task-carriere-1', 'Finaliser le stage', 'Carrière', 'high'),
    makeTask(
      'task-carriere-2',
      'Trouver un taff (Leclerc, Intermarché, intérim, EHPAD pour le truc de Pierre, boulangerie)',
      'Carrière',
      'high'
    ),
    makeTask(
      'task-carriere-3',
      "Regarder le programme V.I.E pour un métier à l'étranger",
      'Carrière',
      'low'
    ),

    // Admin & Finances
    makeTask(
      'task-admin-1',
      'Virement à Didi : 36 € (raclette)',
      'Admin & Finances',
      'high'
    ),
    makeTask('task-admin-2', 'Passer à la banque', 'Admin & Finances', 'medium'),
    makeTask('task-admin-3', 'Faire les papiers du permis', 'Admin & Finances', 'medium'),
    makeTask(
      'task-admin-4',
      'Vendres habits et lisseur sur Vinted'.replace('Vendres', 'Vendre'),
      'Admin & Finances',
      'low'
    ),
    makeTask('task-admin-5', "Se renseigner sur l'investissement", 'Admin & Finances', 'low'),

    // Perso
    makeTask('task-perso-1', 'Cadeaux de Noël', 'Perso', 'high'),
    makeTask('task-perso-2', 'Aller se faire tester', 'Perso', 'high'),
    makeTask('task-perso-3', 'Préparer le voyage Asie été 2027', 'Perso', 'low'),
  ];

  // Boîte à idées (Si tu t'ennuies)
  const ideaTitles = [
    'Aller se balader avec France',
    'Cuisiner',
    'Aller pique-niquer à la plage',
    'Aller voir Louisa à Nantes',
    'Rando avec les gars',
    'Aller surfer',
    "Regarder pour organiser le voyage de l'année prochaine",
    "Tester le kickboxing, l'escalade, etc.",
    'Soirée (Maison de Bois, Jetlag, Central do Brasil, Hublot / ancien Iboat)',
    "Se renseigner pour études de pilote et écoles d'ingénieurs",
    "Simulateur de vol ou vol d'initiation",
    'Voir Gaspard, Stella et Pierre à Paris',
  ];

  const ideaTasks: Task[] = ideaTitles.map((title, idx) =>
    makeTask(`idea-${idx + 1}`, title, 'Idées', 'low', '')
  );

  // 3. 3 séances historiques de référence avec perfs actuelles exactes
  const tpl1 = DEFAULT_TEMPLATES[0];
  const tpl2 = DEFAULT_TEMPLATES[1];
  const tpl3 = DEFAULT_TEMPLATES[2];

  const buildSets = (pairs: Array<[number, number]>, doneAt: string) =>
    pairs.map(([weight_kg, reps]) => ({
      id: generateId(),
      weight_kg,
      reps,
      completed: true,
      completed_at: doneAt,
    }));

  const buildExercisesFromTpl = (
    tpl: (typeof DEFAULT_TEMPLATES)[number],
    setsByIdx: Array<Array<[number, number]>>,
    doneAt: string
  ): WorkoutExercise[] =>
    tpl.exercises.map((ex, i) => ({
      id: generateId(),
      name: ex.name,
      repRange: ex.repRange,
      restSeconds: ex.restSeconds,
      instructions: ex.instructions,
      progressionGoal: ex.progressionGoal,
      sets: buildSets(setsByIdx[i] ?? [], doneAt),
    }));

  const d1 = addDays(today, -3);
  const d2 = addDays(today, -2);
  const d3 = addDays(today, -1);

  const workouts: Workout[] = [
    {
      id: 'ref-wk-bras-epaules',
      date: d1,
      title: tpl1.name,
      template_id: tpl1.id,
      started_at: `${d1}T18:00:00.000Z`,
      finished_at: `${d1}T18:48:00.000Z`,
      duration_sec: 2880,
      notes: tpl1.notes,
      updated_at: nowIso,
      exercises: buildExercisesFromTpl(
        tpl1,
        [
          [[40, 10], [40, 10], [40, 12], [40, 12]],
          [[14, 8], [14, 8], [14, 8], [14, 9]],
          [[18, 11], [18, 11], [18, 12]],
          [[16, 8], [16, 8], [16, 9]],
          [[12, 13], [12, 13], [12, 12], [12, 10]],
          [[0, 12], [0, 12], [0, 12]],
        ],
        `${d1}T18:48:00.000Z`
      ),
    },
    {
      id: 'ref-wk-jambes',
      date: d2,
      title: tpl2.name,
      template_id: tpl2.id,
      started_at: `${d2}T17:30:00.000Z`,
      finished_at: `${d2}T18:23:00.000Z`,
      duration_sec: 3180,
      updated_at: nowIso,
      exercises: buildExercisesFromTpl(
        tpl2,
        [
          [[100, 8], [100, 8], [100, 9], [100, 15]],
          [[36, 10], [36, 12], [43, 8]],
          [[29, 13], [29, 13], [29, 20]],
          [[36, 15], [36, 15], [36, 20]],
          [[20, 15], [20, 15], [20, 20]],
        ],
        `${d2}T18:23:00.000Z`
      ),
    },
    {
      id: 'ref-wk-pecs-dos',
      date: d3,
      title: tpl3.name,
      template_id: tpl3.id,
      started_at: `${d3}T12:15:00.000Z`,
      finished_at: `${d3}T13:15:00.000Z`,
      duration_sec: 3600,
      notes: tpl3.notes,
      updated_at: nowIso,
      exercises: buildExercisesFromTpl(
        tpl3,
        [
          [[42.5, 6], [42.5, 6], [42.5, 6], [42.5, 6]],
          [[20, 7], [20, 7], [20, 7], [20, 6]],
          [[0, 25], [0, 25], [0, 25], [0, 25]],
          [[65, 8], [65, 8], [65, 8], [65, 6]],
          [[0, 12], [0, 12], [0, 11]],
        ],
        `${d3}T13:15:00.000Z`
      ),
    },
  ];

  return {
    goals,
    tasks: [...realTasks, ...ideaTasks],
    workouts,
  };
}

export async function seedDemoDataIfEmpty(): Promise<boolean> {
  const alreadySeededReal = localStorage.getItem(REAL_SEED_FLAG_KEY) === '1';
  if (alreadySeededReal) {
    return false;
  }

  const hadLegacyDemo = localStorage.getItem(LEGACY_DEMO_FLAG_KEY) === '1';
  const [taskCount, workoutCount, goalCount] = await Promise.all([
    db.tasks.count(),
    db.workouts.count(),
    db.goals.count(),
  ]);

  const isEmpty = taskCount === 0 && workoutCount === 0 && goalCount === 0;
  if (!isEmpty && !hadLegacyDemo) {
    // Preserve user-entered/remote data if DB already has non-demo content
    localStorage.setItem(REAL_SEED_FLAG_KEY, '1');
    return false;
  }

  await resetRealData();
  return true;
}

export async function resetRealData(): Promise<void> {
  const { goals, tasks, workouts } = buildRealSeedData();

  await db.transaction(
    'rw',
    [db.goals, db.tasks, db.workouts, db.healthCheckins, db.agentActions, db.syncQueue],
    async () => {
      await Promise.all([
        db.goals.clear(),
        db.tasks.clear(),
        db.workouts.clear(),
        db.healthCheckins.clear(),
        db.agentActions.clear(),
        db.syncQueue.clear(),
      ]);
      await db.goals.bulkPut(goals);
      await db.tasks.bulkPut(tasks);
      await db.workouts.bulkPut(workouts);
    }
  );

  setActiveWorkoutId(null);
  resetTemplatesToDefault();
  localStorage.removeItem(LEGACY_DEMO_FLAG_KEY);
  localStorage.setItem(REAL_SEED_FLAG_KEY, '1');
}
