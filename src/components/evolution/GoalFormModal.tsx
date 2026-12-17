import { Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { Goal, GoalStatus } from '../../types';
import { generateId } from '../../utils/id';
import { ModalSheet } from '../layout/ModalSheet';

interface GoalFormModalProps {
  open: boolean;
  initialGoal: Goal | null;
  onClose: () => void;
  onSave: (goal: Goal) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const CATEGORIES: string[] = [
  'Sport',
  'Études',
  'Carrière',
  'Admin & Finances',
  'Perso',
  'Dettes',
];
const STATUSES: Array<{ value: GoalStatus; label: string }> = [
  { value: 'active', label: 'Actif' },
  { value: 'completed', label: 'Atteint' },
  { value: 'paused', label: 'En pause' },
];

export function GoalFormModal({
  open,
  initialGoal,
  onClose,
  onSave,
  onDelete,
}: GoalFormModalProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('Sport');
  const [currentValue, setCurrentValue] = useState('0');
  const [targetValue, setTargetValue] = useState('10');
  const [unit, setUnit] = useState('');
  const [deadline, setDeadline] = useState('');
  const [status, setStatus] = useState<GoalStatus>('active');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialGoal) {
      setTitle(initialGoal.title);
      setCategory(initialGoal.category);
      setCurrentValue(String(initialGoal.current_value));
      setTargetValue(String(initialGoal.target_value));
      setUnit(initialGoal.unit);
      setDeadline(initialGoal.deadline ?? '');
      setStatus(initialGoal.status);
    } else {
      setTitle('');
      setCategory('Sport');
      setCurrentValue('0');
      setTargetValue('10');
      setUnit('');
      setDeadline('');
      setStatus('active');
    }
  }, [open, initialGoal]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || saving) return;

    setSaving(true);
    try {
      const curr = Number(currentValue.replace(',', '.')) || 0;
      const targ = Math.max(0.1, Number(targetValue.replace(',', '.')) || 1);

      await onSave({
        id: initialGoal?.id ?? generateId(),
        title: cleanTitle,
        category,
        current_value: curr,
        target_value: targ,
        unit: unit.trim(),
        deadline: deadline || undefined,
        status,
        updated_at: new Date().toISOString(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initialGoal ? 'Modifier l’objectif' : 'Nouvel objectif'}
      subtitle="Suivi chiffré synchronisé avec Google Sheets"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
            Titre
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex : Dips lestés +50 kg"
            className="min-h-[44px] w-full rounded-xl border border-line-light bg-slate-50 px-3.5 text-sm outline-none focus:border-accent dark:border-line-dark dark:bg-bg-dark"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
              Actuel
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={currentValue}
              onChange={(e) => setCurrentValue(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-line-light bg-slate-50 px-3 text-sm outline-none focus:border-accent dark:border-line-dark dark:bg-bg-dark"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
              Cible
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={targetValue}
              onChange={(e) => setTargetValue(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-line-light bg-slate-50 px-3 text-sm outline-none focus:border-accent dark:border-line-dark dark:bg-bg-dark"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
              Unité
            </label>
            <input
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="kg, livres…"
              className="min-h-[44px] w-full rounded-xl border border-line-light bg-slate-50 px-3 text-sm outline-none focus:border-accent dark:border-line-dark dark:bg-bg-dark"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
            Catégorie
          </label>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[40px] rounded-xl border px-3 text-xs font-medium transition ${
                  category === cat
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line-light bg-slate-50 text-slate-600 dark:border-line-dark dark:bg-bg-dark dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
              Échéance (opt.)
            </label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-line-light bg-slate-50 px-3 text-sm outline-none focus:border-accent dark:border-line-dark dark:bg-bg-dark"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
              Statut
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as GoalStatus)}
              className="min-h-[44px] w-full rounded-xl border border-line-light bg-slate-50 px-3 text-sm outline-none focus:border-accent dark:border-line-dark dark:bg-bg-dark"
            >
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2">
          {initialGoal && (
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await onDelete(initialGoal.id);
                  onClose();
                } finally {
                  setSaving(false);
                }
              }}
              aria-label="Supprimer objectif"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-500"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="min-h-[44px] flex-1 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50"
          >
            {initialGoal ? 'Enregistrer' : 'Créer l’objectif'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
