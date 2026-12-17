import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  bgMode?: 'card' | 'grouped';
  children: ReactNode;
}

export function ModalSheet({
  open,
  onClose,
  title,
  subtitle,
  bgMode = 'card',
  children,
}: ModalSheetProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const surfaceClass =
    bgMode === 'grouped'
      ? 'bg-bg-light dark:bg-bg-dark'
      : 'bg-white dark:bg-[#1C1C1E]';

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`animate-sheet-up w-full max-w-md max-h-[92dvh] flex flex-col rounded-t-[26px] sm:rounded-[26px] shadow-2xl ${surfaceClass}`}
      >
        <div className="mx-auto mt-2 h-[5px] w-9 shrink-0 rounded-full bg-slate-300 dark:bg-white/25 sm:hidden" />

        <div className="flex items-center justify-between border-b border-[0.5px] border-line-light/70 px-5 py-3.5 dark:border-[#545458]/50">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold tracking-tight truncate">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-[12px] text-[#8E8E93] truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-fill-light text-slate-600 transition active:opacity-60 dark:bg-fill-dark dark:text-slate-300"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        <div className="overflow-y-auto px-4 py-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>
  );
}
