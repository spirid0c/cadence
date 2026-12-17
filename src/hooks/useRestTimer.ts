import { useCallback, useEffect, useRef, useState } from 'react';
import { playRestDoneChime } from '../utils/audio';

const TIMER_STORAGE_KEY = 'cadence_rest_timer';

interface PersistedTimer {
  endsAt: number;
  totalSec: number;
}

function loadPersistedTimer(): PersistedTimer | null {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedTimer>;
    if (
      typeof parsed.endsAt === 'number' &&
      typeof parsed.totalSec === 'number' &&
      parsed.endsAt > Date.now()
    ) {
      return { endsAt: parsed.endsAt, totalSec: parsed.totalSec };
    }
    localStorage.removeItem(TIMER_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

export interface RestTimerControls {
  remainingSec: number;
  totalSec: number;
  isRunning: boolean;
  isFinished: boolean;
  start: (seconds: number) => void;
  addSeconds: (delta: number) => void;
  skip: () => void;
  dismissFinished: () => void;
}

export function useRestTimer(): RestTimerControls {
  const initial = loadPersistedTimer();
  const [endsAt, setEndsAt] = useState<number | null>(initial?.endsAt ?? null);
  const [totalSec, setTotalSec] = useState<number>(initial?.totalSec ?? 0);
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    initial ? Math.max(0, Math.ceil((initial.endsAt - Date.now()) / 1000)) : 0
  );
  const [isFinished, setIsFinished] = useState(false);
  const chimedRef = useRef(false);

  useEffect(() => {
    if (endsAt === null) {
      localStorage.removeItem(TIMER_STORAGE_KEY);
      return;
    }

    localStorage.setItem(
      TIMER_STORAGE_KEY,
      JSON.stringify({ endsAt, totalSec })
    );

    const tick = () => {
      const left = Math.ceil((endsAt - Date.now()) / 1000);
      if (left <= 0) {
        setRemainingSec(0);
        setEndsAt(null);
        setIsFinished(true);
        localStorage.removeItem(TIMER_STORAGE_KEY);
        if (!chimedRef.current) {
          chimedRef.current = true;
          playRestDoneChime();
        }
      } else {
        setRemainingSec(left);
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [endsAt, totalSec]);

  const start = useCallback((seconds: number) => {
    const safe = Math.max(5, Math.round(seconds));
    chimedRef.current = false;
    setIsFinished(false);
    setTotalSec(safe);
    setRemainingSec(safe);
    setEndsAt(Date.now() + safe * 1000);
  }, []);

  const addSeconds = useCallback((delta: number) => {
    setEndsAt((prev) => {
      const base = prev ?? Date.now();
      const nextEndsAt = Math.max(Date.now() + 1000, base + delta * 1000);
      const nextRem = Math.ceil((nextEndsAt - Date.now()) / 1000);
      setTotalSec((t) => Math.max(t, nextRem));
      setRemainingSec(nextRem);
      setIsFinished(false);
      chimedRef.current = false;
      return nextEndsAt;
    });
  }, []);

  const skip = useCallback(() => {
    setEndsAt(null);
    setRemainingSec(0);
    setTotalSec(0);
    setIsFinished(false);
    localStorage.removeItem(TIMER_STORAGE_KEY);
  }, []);

  const dismissFinished = useCallback(() => {
    setIsFinished(false);
  }, []);

  return {
    remainingSec,
    totalSec,
    isRunning: endsAt !== null && remainingSec > 0,
    isFinished,
    start,
    addSeconds,
    skip,
    dismissFinished,
  };
}
