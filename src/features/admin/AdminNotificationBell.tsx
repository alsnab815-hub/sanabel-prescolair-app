import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, ClipboardList, FileText } from 'lucide-react';
import { apiRequest } from '../../data/apiClient';
import type { AdminNotificationDto } from '../../domain/officialTypes';

export function AdminNotificationBell() {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<AdminNotificationDto[]>([]);
  const boxRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{
        unreadCount: number;
        notifications: AdminNotificationDto[];
      }>('/api/admin/notifications');
      setUnreadCount(res.unreadCount || 0);
      setItems(res.notifications || []);
    } catch {
      // silent background poll
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadNotifications();
      }
    }, 30_000);
    return () => window.clearInterval(id);
  }, [loadNotifications]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const markAllRead = async () => {
    try {
      await apiRequest('/api/admin/notifications/read', {
        method: 'POST',
        body: JSON.stringify({ all: true }),
      });
      setUnreadCount(0);
      setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    } catch {
      // ignore
    }
  };

  const markOneRead = async (n: AdminNotificationDto) => {
    if (!n.isRead) {
      try {
        await apiRequest('/api/admin/notifications/read', {
          method: 'POST',
          body: JSON.stringify({ id: n.id }),
        });
        setUnreadCount((c) => Math.max(0, c - 1));
        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
      } catch {
        // ignore
      }
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        title="تنبيهات وإشعارات المربيات (الجذاذات والاستمارات)"
        className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[#E8C97E]/40 bg-white/10 text-[#FAF7F0] transition hover:bg-white/20"
      >
        <Bell className="h-4 w-4 text-[#E8C97E]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white shadow-xs tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          dir="rtl"
          className="absolute left-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-[#E4D4B7] bg-white text-[#14161D] shadow-2xl sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-sage-100 bg-[#FAF6EE] px-4 py-2.5">
            <div className="text-xs font-extrabold text-[#5C1224]">
              إشعارات المربيات ({unreadCount} جديد)
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-[#047857] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>تحديد الكل كمقروء</span>
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-sage-100 overflow-y-auto">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                لا توجد إشعارات جديدة حالياً.
              </div>
            ) : (
              items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => void markOneRead(n)}
                  className={`flex w-full cursor-pointer items-start gap-2.5 px-4 py-3 text-right text-xs transition hover:bg-sage-50/70 ${
                    n.isRead ? 'bg-white opacity-75' : 'bg-[#FDF2F4]/45'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      n.eventType === 'lesson_plan_submitted'
                        ? 'bg-[#F3E8FF] text-[#5B21B6]'
                        : 'bg-[#ECFDF5] text-[#047857]'
                    }`}
                  >
                    {n.eventType === 'lesson_plan_submitted' ? (
                      <FileText className="h-3.5 w-3.5" />
                    ) : (
                      <ClipboardList className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-[#5C1224]">{n.title}</div>
                    <div className="mt-0.5 text-[11px] text-slate-600">{n.body}</div>
                    <div className="mt-1 font-mono text-[10px] text-slate-400" dir="ltr">
                      {String(n.createdAt).replace('T', ' ').slice(0, 16)}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
