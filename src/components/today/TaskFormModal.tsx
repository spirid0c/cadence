import { Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { Goal, Task, TaskCategory, TaskPriority } from '../../types';
import { addDays, formatTimeBlock, toDateKey } from '../../utils/date';
import { generateId } from '../../utils/id';
import { ModalSheet } from '../layout/ModalSheet';

interface TaskFormModalProps {
  open: boolean;
  initialTask: Task | null;
  defaultDate?: string;
  defaultTimeBlock?: string;
  goals: Goal[];
  onClose: () => void;
  onSave: (task: Task) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const CATEGORIES: TaskCategory[] = [
  'Études',
  'Carrière',
  'Admin & Finances',
  'Perso',
  'Sport',
];
const PRIORITIES: Array<{ value: TaskPriority; label: string }> = [
  { value: 'high', label: 'Haute' },
  { value: 'medium', label: 'Moyenne' },
  { value: 'low', label: 'Basse' },
];
const TIME_PRESETS = ['08:30 - 10:00', '10:00 - 12:00', '14:00 - 16:00', '18:00 - 19:30'];

export function TaskFormModal({
  open,
  initialTask,
  defaultDate = '',
  defaultTimeBlock = '',
  goals,
  onClose,
  onSave,
  onDelete,
}: TaskFormModalProps) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [timeBlock, setTimeBlock] = useState('');
  const [category, setCategory] = useState<TaskCategory>('Perso');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [goalId, setGoalId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const todayKey = toDateKey();
  const tomorrowKey = addDays(todayKey, 1);

  useEffect(() => {
    if (!open) return;
    if (initialTask) {
      setTitle(initialTask.title);
      setDate(initialTask.date);
      setTimeBlock(formatTimeBlock(initialTask.time_block));
      setCategory(initialTask.category === 'Idées' ? 'Perso' : initialTask.category);
      setPriority(initialTask.priority);
      setGoalId(initialTask.goal_id ?? '');
      setNotes(initialTask.notes ?? '');
    } else {
      setTitle('');
      setDate(defaultDate);
      setTimeBlock(defaultTimeBlock);
      setCategory('Perso');
      setPriority('medium');
      setGoalId('');
      setNotes('');
    }
  }, [open, initialTask, defaultDate, defaultTimeBlock]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || saving) return;

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const cleanDate = date.trim();
      const isCompleted = initialTask?.completed ?? false;
      const task: Task = {
        id: initialTask?.id ?? generateId(),
        title: cleanTitle,
        date: cleanDate,
        time_block: timeBlock.trim(),
        priority,
        category,
        status: isCompleted ? 'done' : cleanDate ? 'scheduled' : 'inbox',
        goal_id: goalId || undefined,
        completed: isCompleted,
        completed_at: initialTask?.completed_at,
        notes: notes.trim() || undefined,
        created_at: initialTask?.created_at ?? nowIso,
        updated_at: nowIso,
      };
      await onSave(task);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialTask || saving) return;
    setSaving(true);
    try {
      await onDelete(initialTask.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initialTask ? 'Modifier la tâche' : 'Nouvelle tâche'}
      subtitle="Laisse la date vide pour l'envoyer dans À planifier"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#8E8E93]">
            Titre
          </label>
          <input
            type="text"
            required
            autoFocus={!initialTask}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex : Appeler le garage, réviser…"
            className="min-h-[44px] w-full rounded-xl bg-bg-light px-3.5 text-[15px] outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
          />
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#8E8E93]">
                Date (optionnelle)
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl bg-bg-light px-3 text-[14px] outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#8E8E93]">
                Créneau horaire
              </label>
              <input
                type="text"
                value={timeBlock}
                onChange={(e) => setTimeBlock(e.target.value)}
                placeholder="09:00 - 10:30"
                className="min-h-[44px] w-full rounded-xl bg-bg-light px-3 text-[14px] outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDate('')}
              className={`min-h-[34px] rounded-full px-3 text-[12px] font-semibold transition ${
                date === ''
                  ? 'bg-accent text-accent-fg'
                  : 'bg-bg-light text-slate-600 dark:bg-fill-dark dark:text-white/75'
              }`}
            >
              Sans date
            </button>
            <button
              type="button"
              onClick={() => setDate(todayKey)}
              className={`min-h-[34px] rounded-full px-3 text-[12px] font-semibold transition ${
                date === todayKey
                  ? 'bg-accent text-accent-fg'
                  : 'bg-bg-light text-slate-600 dark:bg-fill-dark dark:text-white/75'
              }`}
            >
              Aujourd&apos;hui
            </button>
            <button
              type="button"
              onClick={() => setDate(tomorrowKey)}
              className={`min-h-[34px] rounded-full px-3 text-[12px] font-semibold transition ${
                date === tomorrowKey
                  ? 'bg-accent text-accent-fg'
                  : 'bg-bg-light text-slate-600 dark:bg-fill-dark dark:text-white/75'
              }`}
            >
              Demain
            </button>
          </div>

          {date === '' && (
            <p className="text-[11.5px] font-medium text-accent">
              Sans date → enregistrée dans À planifier (Inbox)
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TIME_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setTimeBlock(preset)}
              className="min-h-[32px] rounded-full bg-bg-light px-2.5 text-[11.5px] text-slate-600 transition dark:bg-fill-dark dark:text-white/75"
            >
              {preset}
            </button>
          ))}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#8E8E93]">
            Catégorie
          </label>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[38px] rounded-full px-3.5 text-xs font-semibold transition active:scale-95 ${
                  category === cat
                    ? 'bg-accent text-accent-fg'
                    : 'bg-bg-light text-slate-600 dark:bg-fill-dark dark:text-white/75'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#8E8E93]">
            Priorité
          </label>
          <div className="grid grid-cols-3 gap-2">
            {PRIORITIES.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setPriority(p.value)}
                className={`min-h-[40px] rounded-xl text-xs font-semibold transition active:scale-95 ${
                  priority === p.value
                    ? 'bg-accent text-accent-fg'
                    : 'bg-bg-light text-slate-600 dark:bg-fill-dark dark:text-white/75'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {goals.length > 0 && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#8E8E93]">
              Objectif lié (optionnel)
            </label>
            <select
              value={goalId}
              onChange={(e) => setGoalId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl bg-bg-light px-3 text-[14px] outline-none dark:bg-fill-dark"
            >
              <option value="">Aucun objectif</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#8E8E93]">
            Notes (optionnel)
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Détails ou liens utiles…"
            className="w-full rounded-xl bg-bg-light p-3 text-[14px] outline-none focus:ring-2 focus:ring-accent/40 dark:bg-fill-dark"
          />
        </div>

        <div className="flex items-center gap-2 pt-1">
          {initialTask && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              aria-label="Supprimer la tâche"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FF453A]/15 text-[#FF453A] transition active:scale-95"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="min-h-[46px] flex-1 rounded-xl bg-accent px-4 text-[15px] font-semibold text-accent-fg transition active:opacity-80 disabled:opacity-40"
          >
            {initialTask ? 'Enregistrer' : 'Ajouter la tâche'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
