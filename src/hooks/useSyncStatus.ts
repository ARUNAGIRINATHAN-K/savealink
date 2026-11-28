import { useCallback, useEffect, useState } from 'react';
import {
  getSyncStatusSnapshot,
  refreshConnectionStatus,
  subscribeSyncStatus,
} from '../services/syncService';
import { SyncStatusSnapshot } from '../types';

export function useSyncStatus(onRefresh?: () => Promise<void>) {
  const [status, setStatus] = useState<SyncStatusSnapshot>(() => getSyncStatusSnapshot());

  useEffect(() => {
    const unsubscribe = subscribeSyncStatus(setStatus);
    refreshConnectionStatus();

    const handleOnline = () => {
      refreshConnectionStatus();
      if (onRefresh) void onRefresh();
    };

    const handleOffline = () => {
      refreshConnectionStatus();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [onRefresh]);

  const syncNow = useCallback(async () => {
    if (!onRefresh) return false;
    try {
      await onRefresh();
      return true;
    } catch {
      return false;
    }
  }, [onRefresh]);

  return { status, syncNow };
}
