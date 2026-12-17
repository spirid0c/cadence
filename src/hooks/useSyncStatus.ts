import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../db/db';
import {
  getSyncRuntimeState,
  subscribeSyncStatus,
  type SyncRuntimeState,
} from '../services/syncEngine';
import type { SyncStatusState } from '../types';

export function useSyncStatus(): SyncStatusState {
  const [runtime, setRuntime] = useState<SyncRuntimeState>(() => getSyncRuntimeState());
  const pendingCount = useLiveQuery(() => db.syncQueue.count(), [], 0);

  useEffect(() => {
    return subscribeSyncStatus(setRuntime);
  }, []);

  return {
    ...runtime,
    pendingCount,
  };
}
