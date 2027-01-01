import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import type { SyncState } from '../../application/useSyncStatus';

export function SyncStatusBadge({
  syncState,
  lastSyncedAt,
  onSyncNow,
}: {
  syncState: SyncState;
  lastSyncedAt: Date | null;
  onSyncNow: () => void;
}) {
  const timeLabel = lastSyncedAt
    ? lastSyncedAt.toLocaleTimeString('ar-MA', { hour: '2-digit', minute: '2-digit' })
    : null;

  const tone =
    syncState === 'offline'
      ? 'border-red-200 bg-red-50 text-red-700'
      : syncState === 'syncing'
        ? 'border-sky-200 bg-sky-50 text-sky-800'
        : 'border-emerald-200 bg-emerald-50/80 text-emerald-800';

  const label =
    syncState === 'offline'
      ? 'تعذر الاتصال'
      : syncState === 'syncing'
        ? 'جارٍ التحديث...'
        : timeLabel
          ? `تمت المزامنة (${timeLabel})`
          : 'تمت المزامنة';

  return (
    <button
      type="button"
      onClick={onSyncNow}
      disabled={syncState === 'syncing'}
      title="تحديث البيانات الآن من قاعدة البيانات السحابية"
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition hover:opacity-90 disabled:cursor-wait ${tone}`}
    >
      {syncState === 'offline' ? (
        <CloudOff className="h-3.5 w-3.5 shrink-0" />
      ) : syncState === 'syncing' ? (
        <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
      ) : (
        <Cloud className="h-3.5 w-3.5 shrink-0" />
      )}
      <span>{label}</span>
    </button>
  );
}
