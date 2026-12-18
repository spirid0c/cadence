import { GraduationCap, MapPin } from 'lucide-react';
import type { ScheduleEvent } from '../../types';

interface ScheduleEventRowProps {
  event: ScheduleEvent;
}

export function ScheduleEventRow({ event }: ScheduleEventRowProps) {
  const isExam = event.course_type === 'DS';
  const isCancelled = Boolean(event.cancelled);

  const barClass = isCancelled
    ? 'bg-[#636366]'
    : isExam
      ? 'bg-[#FF9F0A]'
      : 'bg-[#5E81F4]';

  const badgeClass = isCancelled
    ? 'bg-fill-light text-[#8E8E93] dark:bg-fill-dark'
    : isExam
      ? 'bg-[#FF9F0A]/18 text-[#FF9F0A]'
      : 'bg-[#5E81F4]/18 text-[#5E81F4]';

  return (
    <div
      className={`flex min-h-[54px] items-center gap-3 px-3.5 py-2.5 ${
        isCancelled ? 'opacity-50' : ''
      }`}
    >
      <span className={`h-9 w-[3.5px] shrink-0 rounded-full ${barClass}`} />

      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${badgeClass}`}
      >
        <GraduationCap className="h-3.5 w-3.5" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p
            className={`truncate text-[14.5px] font-semibold leading-snug ${
              isCancelled ? 'line-through text-[#8E8E93]' : ''
            }`}
          >
            {event.title}
          </p>
          {event.course_type && (
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badgeClass}`}
            >
              {event.course_type}
            </span>
          )}
          {isCancelled && (
            <span className="shrink-0 rounded-full bg-[#FF453A]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FF453A]">
              Annulé
            </span>
          )}
        </div>

        <div className="mt-0.5 flex items-center gap-2 text-[12px] text-[#8E8E93] tabular-nums">
          <span className="shrink-0 font-medium">{event.time_block}</span>
          {event.location && (
            <span className="inline-flex min-w-0 items-center gap-0.5 truncate">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">{event.location}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
