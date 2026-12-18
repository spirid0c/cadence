import { Bell, Plus, Settings, Sparkles, WifiOff } from 'lucide-react';
import type { SyncStatusState } from '../../types';
import { IOSSpinner } from '../ios/IOSSpinner';

interface HeaderProps {
  title: string;
  isScrolled: boolean;
  syncStatus: SyncStatusState;
  pendingAgentCount: number;
  showAddButton?: boolean;
  onAddClick?: () => void;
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
  showAddButton = false,
  onAddClick,
  onSyncNow,
  onOpenAssistant,
  onOpenInbox,
  onOpenSettings,
}: HeaderProps) {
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
      <div className="relative mx-auto flex h-[44px] max-w-md items-center justify-between px-3">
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
              <span className="truncate max-w-[96px] tabular-nums">{statusLabel}</span>
            )}
          </button>
        </div>

        {/* Center: Collapsing iOS Navigation Title */}
        <span
          aria-hidden={!isScrolled}
          className={`pointer-events-none absolute left-1/2 max-w-[140px] -translate-x-1/2 truncate text-center text-[17px] font-semibold tracking-tight transition-opacity duration-200 ${
            isScrolled ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {title}
        </span>

        {/* Right: Clean Borderless iOS Bar Button Items */}
        <div className="flex items-center">
          <button
            type="button"
            onClick={onOpenAssistant}
            aria-label="Assistant Gemini"
            className="flex h-11 w-9 items-center justify-center rounded-full text-accent transition active:opacity-50"
          >
            <Sparkles className="h-[19px] w-[19px]" strokeWidth={2} />
          </button>

          {pendingAgentCount > 0 && (
            <button
              type="button"
              onClick={onOpenInbox}
              aria-label="Inbox Agent"
              className="relative flex h-11 w-9 items-center justify-center rounded-full text-accent transition active:opacity-50"
            >
              <Bell className="h-[19px] w-[19px]" strokeWidth={1.9} />
              <span className="absolute right-1 top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF453A] px-1 text-[10px] font-bold text-white tabular-nums">
                {pendingAgentCount}
              </span>
            </button>
          )}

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
      </div>
    </header>
  );
}
