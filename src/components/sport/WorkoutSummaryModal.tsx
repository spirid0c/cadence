import { CheckCircle2, Trophy } from 'lucide-react';
import { formatDuration, formatShortDate } from '../../utils/date';
import type { WorkoutPRItem } from '../../utils/workout';
import { ModalSheet } from '../layout/ModalSheet';

export interface WorkoutSummaryData {
  title: string;
  date: string;
  durationSec: number;
  totalVolume: number;
  completedSets: number;
  prs: WorkoutPRItem[];
}

interface WorkoutSummaryModalProps {
  summary: WorkoutSummaryData | null;
  onClose: () => void;
}

export function WorkoutSummaryModal({ summary, onClose }: WorkoutSummaryModalProps) {
  return (
    <ModalSheet
      open={Boolean(summary)}
      onClose={onClose}
      title="Séance terminée"
      subtitle={
        summary ? `${summary.title} · ${formatShortDate(summary.date)}` : undefined
      }
    >
      {summary && (
        <div className="space-y-4">
          <div className="flex items-center justify-center py-1">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success/15 text-success">
              <CheckCircle2 className="h-8 w-8" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-bg-light p-3 text-center dark:bg-fill-dark">
              <p className="text-[11px] font-semibold uppercase text-[#8E8E93]">Durée</p>
              <p className="font-rounded mt-1 text-[18px] font-bold tabular-nums">
                {formatDuration(summary.durationSec)}
              </p>
            </div>
            <div className="rounded-2xl bg-bg-light p-3 text-center dark:bg-fill-dark">
              <p className="text-[11px] font-semibold uppercase text-[#8E8E93]">Volume</p>
              <p className="font-rounded mt-1 text-[18px] font-bold tabular-nums">
                {summary.totalVolume.toLocaleString('fr-FR')} kg
              </p>
            </div>
            <div className="rounded-2xl bg-bg-light p-3 text-center dark:bg-fill-dark">
              <p className="text-[11px] font-semibold uppercase text-[#8E8E93]">Séries</p>
              <p className="font-rounded mt-1 text-[18px] font-bold tabular-nums">
                {summary.completedSets}
              </p>
            </div>
          </div>

          {summary.prs.length > 0 && (
            <div className="space-y-2 rounded-2xl bg-[#FF9F0A]/12 p-3.5">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#FF9F0A]">
                <Trophy className="h-4 w-4" />
                <span>
                  {summary.prs.length} nouveau{summary.prs.length > 1 ? 'x' : ''} record
                  {summary.prs.length > 1 ? 's' : ''} !
                </span>
              </div>
              <div className="space-y-1">
                {summary.prs.map((pr) => (
                  <div
                    key={pr.exerciseName}
                    className="flex items-center justify-between text-[13px]"
                  >
                    <span className="font-medium">{pr.exerciseName}</span>
                    <span className="font-rounded font-bold text-[#FF9F0A] tabular-nums">
                      {pr.weight_kg} kg × {pr.reps}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] w-full rounded-xl bg-accent px-4 text-[15px] font-semibold text-accent-fg transition active:opacity-80"
          >
            OK
          </button>
        </div>
      )}
    </ModalSheet>
  );
}
