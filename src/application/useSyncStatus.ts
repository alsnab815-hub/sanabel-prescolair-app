import { useCallback, useEffect, useRef, useState } from 'react';

export type SyncState = 'synced' | 'syncing' | 'offline';

export function useSyncStatus(
  onRefresh: () => Promise<void>,
  { intervalMs = 20_000, enabled = true }: { intervalMs?: number; enabled?: boolean } = {}
) {
  const [syncState, setSyncState] = useState<SyncState>(
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const inFlightRef = useRef(false);
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;

  const syncNow = useCallback(async () => {
    if (inFlightRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncState('offline');
      return;
    }
    inFlightRef.current = true;
    setSyncState('syncing');
    try {
      await refreshRef.current();
      setLastSyncedAt(new Date());
      setSyncState('synced');
    } catch {
      setSyncState('offline');
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const handleOnline = () => {
      void syncNow();
    };
    const handleOffline = () => {
      setSyncState('offline');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncNow();
      }
    };
    const handleFocus = () => {
      void syncNow();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncNow();
      }
    }, intervalMs);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.clearInterval(timer);
    };
  }, [enabled, intervalMs, syncNow]);

  return { syncState, lastSyncedAt, syncNow };
}
