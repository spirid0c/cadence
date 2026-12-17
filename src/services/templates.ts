import type { WorkoutTemplate } from '../types';

const TEMPLATES_KEY = 'cadence_workout_templates_v2';

export const DEFAULT_TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'tpl-bras-epaules',
    name: 'Bras & Épaules',
    dayLabel: 'Lundi',
    durationLabel: '~45-50 min',
    notes:
      'Séries en ligne droite (ou option supersets antagonistes 1+2 et 3+4 avec 45s de repos).',
    exercises: [
      {
        name: 'Barre au front derrière la tête (barre EZ/droite)',
        defaultSets: 4,
        repRange: '4x8-12 (RIR 0-1)',
        restSeconds: 90,
        instructions:
          "Coudes fixes largeur d'épaules, descendre légèrement derrière le crâne en contrôlant 2s.",
        progressionGoal: 'Valider 4x12 propres à 40 kg puis augmenter.',
      },
      {
        name: 'Curl en supination (barre EZ ou haltères incliné)',
        defaultSets: 4,
        repRange: '4x8-12 (RIR 0-1)',
        restSeconds: 80,
        instructions:
          'Paumes vers le plafond, coudes fixes, zéro élan, descente contrôlée.',
        progressionGoal: 'Rester entre 8 et 12 reps strictes.',
      },
      {
        name: 'Extensions triceps poulie haute (corde ou barre)',
        defaultSets: 3,
        repRange: '3x10-15 (RIR 0-1)',
        restSeconds: 65,
        instructions:
          'Coudes collés aux côtes, verrouiller en bas avec micro-pause.',
        progressionGoal: "Approcher l'échec entre 10 et 15 reps.",
      },
      {
        name: 'Curls marteau (haltères)',
        defaultSets: 3,
        repRange: '3x8-10 (RIR 0-1)',
        restSeconds: 65,
        instructions:
          'Prise neutre, contrôler la descente sans balancer les épaules.',
        progressionGoal: 'Consolider 16 kg (ou 3x12 à 14 kg).',
      },
      {
        name: 'Élévations latérales',
        defaultSets: 4,
        repRange: '4x12-15 (RIR 0-1)',
        restSeconds: 60,
        instructions:
          "Bras légèrement fléchis, hauteur d'épaules sans élan, 1s de pause en haut.",
        progressionGoal: 'Valider 4x15 propres à 12 kg.',
      },
      {
        name: 'Abdos (relevés de jambes suspendu)',
        defaultSets: 3,
        repRange: '3x10-12 (RIR 0-1)',
        restSeconds: 60,
        instructions:
          'Strict sans balancement, enrouler le bassin, descente freinée.',
        progressionGoal: 'Valider 3x12 strictes.',
      },
    ],
  },
  {
    id: 'tpl-jambes',
    name: 'Jambes - Machines',
    dayLabel: 'Mardi',
    durationLabel: '~50-55 min',
    exercises: [
      {
        name: 'Presse à cuisses inclinée (45°) / Hack Squat',
        defaultSets: 4,
        repRange: '4x8-10 (RIR 1-2)',
        restSeconds: 150,
        instructions:
          "Pieds largeur d'épaules bas sur le plateau, amplitude max sans décoller le bas du dos, micro-pause sans rebond.",
        progressionGoal: 'Stabiliser 4 séries propres dans la plage 8-10 reps.',
      },
      {
        name: 'Leg Curl assis',
        defaultSets: 3,
        repRange: '3x10-12 (RIR 0-1)',
        restSeconds: 90,
        instructions:
          'Cuisses plaquées, tirage explosif, remontée contrôlée sur 3s.',
        progressionGoal: "Valider 3x12 propres puis monter d'un cran.",
      },
      {
        name: 'Leg Extension',
        defaultSets: 3,
        repRange: '3x12-15 (RIR 0-1)',
        restSeconds: 75,
        instructions:
          'Fesses collées au siège, 1s de contraction en haut, freiner la descente.',
        progressionGoal: 'Monter vers 3x15 propres à 29 kg puis augmenter.',
      },
      {
        name: 'Adducteurs machine',
        defaultSets: 3,
        repRange: '3x12-15 (RIR 0-1)',
        restSeconds: 65,
        instructions:
          'Étirement max, fermeture contrôlée avec courte pause jambes serrées.',
        progressionGoal: 'Monter la charge dès que 3x15 est facile.',
      },
      {
        name: 'Extensions mollets presse/machine',
        defaultSets: 3,
        repRange: '3x12-15 (RIR 0-1)',
        restSeconds: 60,
        instructions:
          'Genoux déverrouillés, 2s de pause en bas pour couper le rebond.',
        progressionGoal: 'Monter progressivement la charge avec 2s de pause en bas.',
      },
    ],
  },
  {
    id: 'tpl-pecs-dos',
    name: 'Pecs / Dos',
    dayLabel: 'Mercredi',
    durationLabel: '~55-65 min',
    notes:
      'Format conseillé en séries alternées antagonistes (Dips/Tractions 2 min repos ; Pompes/Rowing 1m30 repos) ou en ligne droite.',
    exercises: [
      {
        name: 'Dips lestés (buste penché)',
        defaultSets: 4,
        repRange: '4x5-8 (RIR 1-2)',
        restSeconds: 180,
        instructions:
          'Amplitude complète (épaule sous le coude), zéro rebond, descendre par la box.',
        progressionGoal:
          'Monter vers 4x7 puis 4x8 propres à 42,5 kg avant de passer à 45 kg.',
      },
      {
        name: 'Tractions pronation lestées',
        defaultSets: 4,
        repRange: '4x5-8 (RIR 1-2)',
        restSeconds: 150,
        instructions:
          'Abaisser les épaules avant de tirer, viser la barre avec le haut des pecs.',
        progressionGoal: 'Valider 4x8 propres à 20 kg puis monter à 22,5 kg.',
      },
      {
        name: 'Pompes',
        defaultSets: 4,
        repRange: '4 séries (RIR 1-2 puis RIR 0)',
        restSeconds: 120,
        instructions:
          'Gainage strict. Option déficit pieds surélevés avec pause 1-2s en bas.',
        progressionGoal:
          '+2-3 reps/semaine ou passer en déficit pieds surélevés (4x10-15).',
      },
      {
        name: 'Rowing barre (barre 20 kg)',
        defaultSets: 4,
        repRange: '4x8-10 (RIR 1-2 puis RIR 0)',
        restSeconds: 105,
        instructions:
          'Buste stable. Sur 2 séries, élargir la prise (coudes ~60°) vers le haut du ventre.',
        progressionGoal: 'Monter à 67,5 ou 70 kg sur 4 séries.',
      },
      {
        name: 'Abdos (relevés de jambes suspendu / crunch poulie)',
        defaultSets: 3,
        repRange: '3x10-12 (RIR 0-1)',
        restSeconds: 60,
        progressionGoal: 'Valider 3x12 strictes puis alourdir ou durcir le levier.',
      },
    ],
  },
];

export function loadTemplates(): WorkoutTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    if (!raw) {
      localStorage.setItem(TEMPLATES_KEY, JSON.stringify(DEFAULT_TEMPLATES));
      return DEFAULT_TEMPLATES;
    }
    const parsed = JSON.parse(raw) as WorkoutTemplate[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_TEMPLATES;
    }
    return parsed;
  } catch {
    return DEFAULT_TEMPLATES;
  }
}

export function saveTemplates(templates: WorkoutTemplate[]): void {
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
}

export function resetTemplatesToDefault(): WorkoutTemplate[] {
  saveTemplates(DEFAULT_TEMPLATES);
  return DEFAULT_TEMPLATES;
}

export function upsertTemplate(tpl: WorkoutTemplate): WorkoutTemplate[] {
  const current = loadTemplates();
  const idx = current.findIndex((t) => t.id === tpl.id);
  const next =
    idx >= 0
      ? current.map((t, i) => (i === idx ? tpl : t))
      : [...current, tpl];
  saveTemplates(next);
  return next;
}

export function deleteTemplate(id: string): WorkoutTemplate[] {
  const next = loadTemplates().filter((t) => t.id !== id);
  saveTemplates(next);
  return next;
}
