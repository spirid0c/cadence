import { Activity, CheckCircle2, Dumbbell, Heart } from 'lucide-react';
import type { TabId } from '../../types';

interface BottomNavProps {
  activeTab: TabId;
  onChangeTab: (tab: TabId) => void;
}

const ITEMS: Array<{ id: TabId; label: string; Icon: typeof CheckCircle2 }> = [
  { id: 'today', label: "Aujourd'hui", Icon: CheckCircle2 },
  { id: 'sport', label: 'Sport', Icon: Dumbbell },
  { id: 'health', label: 'Santé', Icon: Heart },
  { id: 'evolution', label: 'Résumé', Icon: Activity },
];

export function BottomNav({ activeTab, onChangeTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[0.5px] border-line-light/70 bg-bg-light/80 backdrop-blur-2xl backdrop-saturate-150 dark:border-[#545458]/50 dark:bg-bg-dark/75 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid max-w-md grid-cols-4 px-2 pt-1 pb-0.5">
        {ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              className={`flex min-h-[49px] flex-col items-center justify-center gap-0.5 transition active:opacity-60 ${
                active ? 'text-accent' : 'text-[#8E8E93]'
              }`}
            >
              <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.2 : 1.75} />
              <span className="text-[10px] font-medium tracking-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
