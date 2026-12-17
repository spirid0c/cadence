import { useEffect } from 'react';

interface IOSActionSheetProps {
  open: boolean;
  title?: string;
  message?: string;
  destructiveLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function IOSActionSheet({
  open,
  title,
  message,
  destructiveLabel,
  cancelLabel = 'Annuler',
  onConfirm,
  onCancel,
}: IOSActionSheetProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px]"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up w-full max-w-md space-y-2 px-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
      >
        <div className="overflow-hidden rounded-[14px] bg-white/95 backdrop-blur-2xl dark:bg-[#2C2C2E]/95">
          {(title || message) && (
            <div className="px-4 py-3.5 text-center">
              {title && (
                <p className="text-[13px] font-semibold text-slate-500 dark:text-[#8E8E93]">
                  {title}
                </p>
              )}
              {message && (
                <p className="mt-0.5 text-[12px] text-slate-400 dark:text-[#8E8E93]">
                  {message}
                </p>
              )}
            </div>
          )}
          {(title || message) && <div className="ios-hairline" />}
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[56px] w-full text-center text-[17px] font-normal text-[#FF3B30] transition active:bg-black/5 dark:text-[#FF453A] dark:active:bg-white/10"
          >
            {destructiveLabel}
          </button>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="min-h-[56px] w-full rounded-[14px] bg-white text-center text-[17px] font-semibold text-accent transition active:bg-black/5 dark:bg-[#2C2C2E] dark:active:bg-white/10"
        >
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}
