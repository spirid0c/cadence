import { Lightbulb, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { deleteTask, saveTask } from '../../services/syncEngine';
import type { Task } from '../../types';
import { toDateKey } from '../../utils/date';
import { generateId } from '../../utils/id';
import { ModalSheet } from '../layout/ModalSheet';

interface IdeasDrawerProps {
  open: boolean;
  ideas: Task[];
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export function IdeasDrawer({ open, ideas, onClose, onNotify }: IdeasDrawerProps) {
  const [newIdea, setNewIdea] = useState('');

  const handleAddIdea = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newIdea.trim();
    if (!clean) return;
    const nowIso = new Date().toISOString();
    await saveTask({
      id: generateId(),
      title: clean,
      date: '',
      time_block: '',
      priority: 'low',
      category: 'Idées',
      completed: false,
      created_at: nowIso,
      updated_at: nowIso,
    });
    setNewIdea('');
    onNotify?.('Idée ajoutée à la boîte.');
  };

  const handlePlanToday = async (idea: Task) => {
    await saveTask({
      ...idea,
      date: toDateKey(),
      category: 'Perso',
      priority: 'low',
    });
    onNotify?.('Planifié pour aujourd’hui.');
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Boîte à idées"
      subtitle="Si tu t'ennuies · Temps libre"
      bgMode="grouped"
    >
      <div className="space-y-4">
        <form onSubmit={handleAddIdea} className="flex gap-2">
          <input
            type="text"
            value={newIdea}
            onChange={(e) => setNewIdea(e.target.value)}
            placeholder="Ajouter une envie ou idée…"
            className="min-h-[44px] flex-1 rounded-xl bg-white px-3.5 text-[15px] outline-none placeholder:text-[#8E8E93] dark:bg-card-dark"
          />
          <button
            type="submit"
            disabled={!newIdea.trim()}
            aria-label="Ajouter l'idée"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-fg disabled:opacity-40"
          >
            <Plus className="h-5 w-5" />
          </button>
        </form>

        {ideas.length === 0 ? (
          <div className="ios-group px-5 py-8 text-center">
            <Lightbulb className="mx-auto mb-2 h-7 w-7 text-[#64D2FF]" />
            <p className="text-[14px] font-medium">Boîte à idées vide</p>
            <p className="mt-1 text-[12px] text-[#8E8E93]">
              Note ici tes envies de sorties, voyages ou activités sans encombrer tes tâches urgentes.
            </p>
          </div>
        ) : (
          <div className="ios-group">
            {ideas.map((idea, idx) => (
              <div key={idea.id}>
                {idx > 0 && <div className="ios-hairline ml-4" />}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#64D2FF]" />
                    <p className="text-[14.5px] leading-snug">{idea.title}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handlePlanToday(idea)}
                      className="min-h-[34px] rounded-full bg-accent/15 px-3 text-[12px] font-semibold text-accent transition active:opacity-65"
                    >
                      + Aujourd’hui
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteTask(idea.id)}
                      aria-label="Supprimer l'idée"
                      className="flex h-9 w-8 items-center justify-center rounded-full text-[#8E8E93] transition hover:text-[#FF453A]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
