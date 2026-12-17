import { Bell, Check, Palette, Plus, Settings, Sparkles, WifiOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PALETTES, type PaletteId } from '../../services/palettes';
import type { SyncStatusState } from '../../types';
import { IOSSpinner } from '../ios/IOSSpinner';

interface HeaderProps {
  title: string;
  isScrolled: boolean;
  syncStatus: SyncStatusState;
  pendingAgentCount: number;
  palette: PaletteId;
  showAddButton?: boolean;
  onAddClick?: () => void;
  onSelectPalette: (id: PaletteId) => void;
  onSyncNow: () => void;
  onOpenAssistant: () => void;
  onOpenInbox: () => void;
  onOpenSettings: () => void;
}

export function Header({
  title,
  isScrolled,
  syncStatus,
  pendingAgentCount,
  palette,
  showAddButton = false,
  onAddClick,
  onSelectPalette,
  onSyncNow,
  onOpenAssistant,
  onOpenInbox,
  onOpenSettings,
}: HeaderProps) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!paletteOpen) return;
    const handlePointer = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPaletteOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPaletteOpen(false);
    };
    window.addEventListener('mousedown', handlePointer);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [paletteOpen]);

  const { isOnline, isConfigured, isSyncing, pendingCount, lastError } = syncStatus;

  let statusLabel = '';
  let dotClass = 'bg-success';
  if (!isOnline) {
    statusLabel = pendingCount > 0 ? `Hors ligne · ${pendingCount}` : 'Hors ligne';
    dotClass = 'bg-[#FF9F0A]';
  } else if (isSyncing) {
    statusLabel = 'Synchro…';
  } else if (pendingCount > 0) {
    statusLabel = `${pendingCount} en attente`;
    dotClass = 'bg-accent';
  } else if (!isConfigured) {
    statusLabel = 'Démo';
    dotClass = 'bg-[#8E8E93]';
  }

  return (
    <header
      className={`sticky top-0 z-30 pt-[env(safe-area-inset-top)] transition-colors duration-200 ${
        isScrolled
          ? 'bg-bg-light/80 backdrop-blur-2xl backdrop-saturate-150 border-b border-[0.5px] border-line-light/70 dark:bg-bg-dark/75 dark:border-[#545458]/50'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div
        ref={popoverRef}
        className="relative mx-auto flex h-[44px] max-w-md items-center justify-between px-3"
      >
        {/* Left: discreet status pill */}
        <div className="flex min-w-0 items-center">
          <button
            type="button"
            onClick={onSyncNow}
            title={lastError || 'Synchroniser maintenant'}
            aria-label="Statut de synchronisation"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-2 py-1 text-[12px] font-medium text-[#8E8E93] transition active:opacity-60"
          >
            {isSyncing ? (
              <IOSSpinner size={14} className="text-accent" />
            ) : !isOnline ? (
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#FF9F0A]" />
            ) : (
              <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
            )}
            {statusLabel && (
              <span className="truncate max-w-[100px] tabular-nums">{statusLabel}</span>
            )}
          </button>
        </div>

        {/* Center: Collapsing iOS Navigation Title */}
        <span
          aria-hidden={!isScrolled}
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 text-[17px] font-semibold tracking-tight transition-opacity duration-200 ${
            isScrolled ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {title}
        </span>

        {/* Right: Borderless iOS Bar Button Items */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={onOpenAssistant}
            aria-label="Assistant Gemini"
            className="flex h-11 w-9 items-center justify-center rounded-full text-accent transition active:opacity-50"
          >
            <Sparkles className="h-[19px] w-[19px]" strokeWidth={2} />
          </button>

          <button
            type="button"
            onClick={() => setPaletteOpen((v) => !v)}
            aria-label="Changer de palette"
            aria-expanded={paletteOpen}
            className={`flex h-11 w-9 items-center justify-center rounded-full transition active:opacity-50 ${
              paletteOpen ? 'text-accent' : 'text-accent/90'
            }`}
          >
            <Palette className="h-[19px] w-[19px]" strokeWidth={1.9} />
          </button>

          <button
            type="button"
            onClick={onOpenInbox}
            aria-label="Inbox Agent"
            className="relative flex h-11 w-9 items-center justify-center rounded-full text-accent transition active:opacity-50"
          >
            <Bell className="h-[19px] w-[19px]" strokeWidth={1.9} />
            {pendingAgentCount > 0 && (
              <span className="absolute right-1 top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF453A] px-1 text-[10px] font-bold text-white tabular-nums">
                {pendingAgentCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Réglages"
            className="flex h-11 w-9 items-center justify-center rounded-full text-accent transition active:opacity-50"
          >
            <Settings className="h-[19px] w-[19px]" strokeWidth={1.9} />
          </button>

          {showAddButton && onAddClick && (
            <button
              type="button"
              onClick={onAddClick}
              aria-label="Nouvelle tâche"
              className="flex h-11 w-9 items-center justify-center rounded-full text-accent transition active:opacity-50"
            >
              <Plus className="h-[22px] w-[22px]" strokeWidth={2.3} />
            </button>
          )}
        </div>

        {/* Floating Quick Palette Switcher */}
        {paletteOpen && (
          <div className="animate-fade-in absolute right-3 top-full z-40 mt-1.5 w-[270px] rounded-2xl bg-white/95 p-3 shadow-2xl backdrop-blur-2xl ring-1 ring-black/5 dark:bg-[#1C1C1E]/95 dark:ring-white/10">
            <p className="mb-1.5 px-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8E8E93]">
              Palettes Apple
            </p>
            <div className="space-y-1">
              {PALETTES.map((p) => {
                const active = p.id === palette;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPalette(p.id)}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition active:scale-[0.98] ${
                      active
                        ? 'bg-accent/15 text-accent'
                        : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex -space-x-1 shrink-0">
                        {p.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="h-4 w-4 rounded-full ring-1 ring-white/25"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold truncate">{p.name}</p>
                        <p className="text-[11px] text-[#8E8E93] truncate">{p.tagline}</p>
                      </div>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0 text-accent" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
