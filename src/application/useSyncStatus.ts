import { useCallback, useEffect, useRef, useState } from 'react';

export type SyncState = 'synced' | 'syncing' | 'offline';

export function useSyncStatus(
  onRefresh: () => Promise<void>,
  {
    intervalMs = 20_000,
    minFocusGapMs = 12_000,
    enabled = true,
  }: { intervalMs?: number; minFocusGapMs?: number; enabled?: boolean } = {}
) {
  const [syncState, setSyncState] = useState<SyncState>(
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const inFlightRef = useRef(false);
  const lastSyncMsRef = useRef(0);
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;

  const syncNow = useCallback(async (force = true) => {
    if (inFlightRef.current) return;
    if (!force && Date.now() - lastSyncMsRef.current < minFocusGapMs) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncState('offline');
      return;
    }
    inFlightRef.current = true;
    setSyncState('syncing');
    try {
      await refreshRef.current();
      lastSyncMsRef.current = Date.now();
      setLastSyncedAt(new Date());
      setSyncState('synced');
    } catch {
      setSyncState('offline');
    } finally {
      inFlightRef.current = false;
    }
  }, [minFocusGapMs]);

  useEffect(() => {
    if (!enabled) return;

    const handleOnline = () => {
      void syncNow(true);
    };
    const handleOffline = () => {
      setSyncState('offline');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncNow(false);
      }
    };
    const handleFocus = () => {
      void syncNow(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncNow(false);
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

  return { syncState, lastSyncedAt, syncNow: () => syncNow(true) };
}
