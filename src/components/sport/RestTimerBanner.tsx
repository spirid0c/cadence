import { CheckCircle2, ChevronUp, Plus, SkipForward, X } from 'lucide-react';
import { useState } from 'react';
import type { RestTimerControls } from '../../hooks/useRestTimer';
import { formatTimer } from '../../utils/date';

interface RestTimerBannerProps {
  timer: RestTimerControls;
  onSelectPreset: (seconds: number) => void;
}

const PRESETS = [
  { label: '1m30', sec: 90 },
  { label: '2m', sec: 120 },
  { label: '3m', sec: 180 },
];

export function RestTimerBanner({ timer, onSelectPreset }: RestTimerBannerProps) {
  const [expanded, setExpanded] = useState(false);

  if (!timer.isRunning && !timer.isFinished) return null;

  const progressRatio =
    timer.totalSec > 0
      ? Math.max(0, Math.min(1, timer.remainingSec / timer.totalSec))
      : 0;
  const radius = 8;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - progressRatio);

  // Compact Dynamic Island Capsule
  if (!expanded) {
    return (
      <div className="pointer-events-none fixed inset-x-0 top-[calc(6px+env(safe-area-inset-top))] z-40 flex justify-center px-4">
        <div className="pointer-events-auto animate-fade-in flex items-center gap-2 rounded-full border border-white/[0.15] bg-black px-3.5 py-1.5 text-white shadow-[0_10px_30px_rgba(0,0,0,0.65)]">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="flex items-center gap-2 text-left active:opacity-75"
          >
            {timer.isFinished ? (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#30D158]" />
                <span className="font-rounded text-[13px] font-semibold text-[#30D158]">
                  Repos terminé
                </span>
              </>
            ) : (
              <>
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 20 20"
                  className="-rotate-90 shrink-0"
                  aria-hidden="true"
                >
                  <circle
                    cx="10"
                    cy="10"
                    r={radius}
                    fill="none"
                    stroke="rgba(255,255,255,0.2)"
                    strokeWidth="2.4"
                  />
                  <circle
                    cx="10"
                    cy="10"
                    r={radius}
                    fill="none"
                    stroke="#0A84FF"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeOffset}
                    className="transition-all duration-200"
                  />
                </svg>
                <span className="font-rounded text-[14px] font-bold tabular-nums">
                  {formatTimer(timer.remainingSec)}
                </span>
                <span className="text-[11px] text-white/60">Repos</span>
              </>
            )}
          </button>

          {timer.isFinished ? (
            <button
              type="button"
              onClick={timer.dismissFinished}
              aria-label="Fermer"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white active:opacity-70"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => timer.addSeconds(15)}
              className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white active:opacity-70"
            >
              +15s
            </button>
          )}
        </div>
      </div>
    );
  }

  // Expanded Live Activity Card
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(8px+env(safe-area-inset-top))] z-40 flex justify-center px-4">
      <div className="pointer-events-auto animate-fade-in w-[min(340px,calc(100vw-2rem))] rounded-[28px] border border-white/[0.15] bg-black p-4 text-white shadow-[0_18px_48px_rgba(0,0,0,0.85)]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
              Minuteur de repos
            </p>
            {timer.isFinished ? (
              <p className="font-rounded mt-0.5 text-xl font-bold text-[#30D158]">
                Repos terminé — À toi !
              </p>
            ) : (
              <p className="font-rounded text-3xl font-bold tracking-tight tabular-nums">
                {formatTimer(timer.remainingSec)}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label="Réduire"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white active:opacity-70"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              timer.isFinished ? 'bg-[#30D158] w-full' : 'bg-[#0A84FF]'
            }`}
            style={timer.isRunning ? { width: `${progressRatio * 100}%` } : undefined}
          />
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.sec}
                type="button"
                onClick={() => {
                  onSelectPreset(p.sec);
                  timer.start(p.sec);
                }}
                className={`min-h-[36px] rounded-full px-3 text-xs font-semibold transition ${
                  timer.totalSec === p.sec && timer.isRunning
                    ? 'bg-white text-black'
                    : 'bg-white/15 text-white/85'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {timer.isRunning ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => timer.addSeconds(15)}
                className="inline-flex min-h-[36px] items-center gap-0.5 rounded-full bg-[#0A84FF] px-3 text-xs font-semibold text-white active:opacity-75"
              >
                <Plus className="h-3.5 w-3.5" />
                15s
              </button>
              <button
                type="button"
                onClick={() => {
                  timer.skip();
                  setExpanded(false);
                }}
                aria-label="Passer"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white active:opacity-75"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                timer.dismissFinished();
                setExpanded(false);
              }}
              className="min-h-[36px] rounded-full bg-[#30D158] px-3.5 text-xs font-bold text-black"
            >
              OK
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
