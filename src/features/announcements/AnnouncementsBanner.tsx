import { useEffect, useState } from 'react';
import { Bell, ChevronDown, ChevronUp, Megaphone } from 'lucide-react';
import { apiRequest } from '../../data/apiClient';
import type { AnnouncementDto } from '../../domain/officialTypes';

/**
 * شريط إعلانات المؤسسة الرسمية يظهر لأولياء الأمور والمربيات فقط عند وجود إعلانات نشطة موجّهة إليهم.
 */
export function AnnouncementsBanner() {
  const [items, setItems] = useState<AnnouncementDto[]>([]);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<{ announcements: AnnouncementDto[] }>('/api/announcements')
      .then((res) => {
        if (active) setItems(res.announcements || []);
      })
      .catch(() => {
        // silent fail — announcements are non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="no-print mb-4 overflow-hidden rounded-2xl border border-[#F5B8C6] bg-gradient-to-l from-[#FDF2F4] via-white to-[#F0F9FF] shadow-xs">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-right transition hover:bg-white/60"
      >
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#7A1C32] text-white">
            <Megaphone className="h-4 w-4" />
          </span>
          <div>
            <div className="text-xs font-extrabold text-emerald-deep sm:text-sm">
              إعلانات إدارة المؤسسة ({items.length})
            </div>
            <div className="text-[10.5px] text-slate-500">
              مراسلات وتنبيهات رسمية صادرة عن إدارة مؤسسة السنابل
            </div>
          </div>
        </div>
        {collapsed ? (
          <ChevronDown className="h-4 w-4 text-slate-500" />
        ) : (
          <ChevronUp className="h-4 w-4 text-slate-500" />
        )}
      </button>

      {!collapsed && (
        <div className="divide-y divide-sage-100 border-t border-sage-200/70 bg-white/80 px-4 py-2">
          {items.map((a) => (
            <article key={a.id} className="py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {a.priority === 'important' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#7A1C32] px-2 py-0.5 text-[10px] font-bold text-white">
                      <Bell className="h-2.5 w-2.5" />
                      هام
                    </span>
                  )}
                  <h3 className="text-xs font-extrabold text-emerald-deep sm:text-sm">
                    {a.title}
                  </h3>
                </div>
                <span className="text-[10px] font-medium text-slate-500">
                  {new Date(a.createdAt).toLocaleDateString('ar-MA', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700">
                {a.body}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
