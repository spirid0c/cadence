import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { WorkoutTemplate } from '../../types';
import { generateId } from '../../utils/id';
import { ModalSheet } from '../layout/ModalSheet';

interface TemplateFormModalProps {
  open: boolean;
  initialTemplate: WorkoutTemplate | null;
  onClose: () => void;
  onSave: (tpl: WorkoutTemplate) => void;
  onDelete: (id: string) => void;
}

export function TemplateFormModal({
  open,
  initialTemplate,
  onClose,
  onSave,
  onDelete,
}: TemplateFormModalProps) {
  const [name, setName] = useState('');
  const [exercises, setExercises] = useState<Array<{ name: string; defaultSets: number }>>([]);
  const [newExName, setNewExName] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialTemplate) {
      setName(initialTemplate.name);
      setExercises(initialTemplate.exercises.map((e) => ({ ...e })));
    } else {
      setName('');
      setExercises([{ name: 'Dips lestés', defaultSets: 3 }]);
    }
    setNewExName('');
  }, [open, initialTemplate]);

  const handleAddExercise = () => {
    const clean = newExName.trim();
    if (!clean) return;
    setExercises((prev) => [...prev, { name: clean, defaultSets: 3 }]);
    setNewExName('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanExercises = exercises
      .map((ex) => ({
        name: ex.name.trim(),
        defaultSets: Math.max(1, Math.min(10, ex.defaultSets || 3)),
      }))
      .filter((ex) => ex.name.length > 0);
    if (!cleanName || cleanExercises.length === 0) return;

    onSave({
      id: initialTemplate?.id ?? `tpl-${generateId()}`,
      name: cleanName,
      exercises: cleanExercises,
    });
    onClose();
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initialTemplate ? 'Modifier le modèle' : 'Nouveau modèle de séance'}
      subtitle="Pré-remplissage rapide hors ligne"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
            Nom du modèle
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex : Push — Force"
            className="min-h-[44px] w-full rounded-xl border border-line-light bg-slate-50 px-3.5 text-sm outline-none focus:border-accent dark:border-line-dark dark:bg-bg-dark"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
            Exercices & séries par défaut
          </label>
          {exercises.map((ex, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={ex.name}
                onChange={(e) =>
                  setExercises((prev) =>
                    prev.map((row, i) =>
                      i === idx ? { ...row, name: e.target.value } : row
                    )
                  )
                }
                className="min-h-[44px] flex-1 rounded-xl border border-line-light bg-slate-50 px-3 text-sm outline-none focus:border-accent dark:border-line-dark dark:bg-bg-dark"
              />
              <input
                type="number"
                min={1}
                max={10}
                value={ex.defaultSets}
                onChange={(e) =>
                  setExercises((prev) =>
                    prev.map((row, i) =>
                      i === idx
                        ? { ...row, defaultSets: Number(e.target.value) || 3 }
                        : row
                    )
                  )
                }
                aria-label="Nombre de séries"
                className="min-h-[44px] w-16 rounded-xl border border-line-light bg-slate-50 px-2 text-center text-sm outline-none focus:border-accent dark:border-line-dark dark:bg-bg-dark"
              />
              <button
                type="button"
                onClick={() =>
                  setExercises((prev) => prev.filter((_, i) => i !== idx))
                }
                aria-label="Retirer exercice"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:text-rose-500"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}

          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={newExName}
              onChange={(e) => setNewExName(e.target.value)}
              placeholder="Ajouter un exercice…"
              className="min-h-[44px] flex-1 rounded-xl border border-line-light bg-slate-50 px-3 text-sm outline-none focus:border-accent dark:border-line-dark dark:bg-bg-dark"
            />
            <button
              type="button"
              onClick={handleAddExercise}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent/40 bg-accent/10 text-accent"
              aria-label="Ajouter exercice au modèle"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2">
          {initialTemplate && (
            <button
              type="button"
              onClick={() => {
                onDelete(initialTemplate.id);
                onClose();
              }}
              aria-label="Supprimer le modèle"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="submit"
            disabled={!name.trim() || exercises.length === 0}
            className="min-h-[44px] flex-1 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50"
          >
            Enregistrer le modèle
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
