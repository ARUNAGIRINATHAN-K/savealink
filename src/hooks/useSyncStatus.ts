import { useCallback, useEffect, useState } from 'react';
import {
  getSyncStatusSnapshot,
  pullCloudToCache,
  refreshSyncCounters,
  subscribeSyncStatus,
} from '../services/syncService';
import { SyncStatusSnapshot } from '../types';

export function useSyncStatus(onSynced?: () => Promise<void>) {
  const [status, setStatus] = useState<SyncStatusSnapshot>(() => getSyncStatusSnapshot());

  useEffect(() => {
    const unsubscribe = subscribeSyncStatus(setStatus);
    void refreshSyncCounters();

    const handleOnline = () => {
      void pullCloudToCache().then((ok) => {
        if (ok && onSynced) void onSynced();
      });
    };

    const handleOffline = () => {
      void refreshSyncCounters();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [onSynced]);

  const syncNow = useCallback(async () => {
    const ok = await pullCloudToCache();
    if (ok && onSynced) {
      await onSynced();
    }
    return ok;
  }, [onSynced]);

  return { status, syncNow };
}

