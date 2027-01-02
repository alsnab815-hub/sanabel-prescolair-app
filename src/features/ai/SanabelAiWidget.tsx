import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Baby,
  Check,
  Copy,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../application/AuthContext';
import { apiRequest } from '../../data/apiClient';

type AiSpaceMode = 'admin' | 'teacher' | 'parent' | 'child';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  usedDbContext?: boolean;
  provider?: string;
}

interface AiStatusResponse {
  enabled: boolean;
  allowChildMode: boolean;
  spaceMode: AiSpaceMode;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  provider: string;
  model: string;
  ephemeral: boolean;
}

const SPACE_META: Record<
  AiSpaceMode,
  { title: string; subtitle: string; badgeClass: string; prompts: string[] }
> = {
  admin: {
    title: 'Sanabel AI — فضاء الإدارة',
    subtitle: 'تحليل المؤسسة، الغيابات، والتقييمات (قراءة فقط)',
    badgeClass: 'bg-[#14161D] text-[#E8C97E]',
    prompts: [
      'أعطني ملخصاً عن إحصائيات المؤسسة والأقسام',
      'ما هو ملخص الغيابات والأطفال الأكثر غياباً؟',
      'أعدّ لي تقريراً إدارياً موجزاً عن تقدم التقييمات',
      'ما هي المؤشرات التي تحتاج إلى متابعة هذا الأسبوع؟',
    ],
  },
  teacher: {
    title: 'Sanabel AI — فضاء المربية',
    subtitle: 'مساعد تربوي ذكي لأقسامك (عربي / دارجة / فرنسي)',
    badgeClass: 'bg-[#5B21B6] text-white',
    prompts: [
      'اقترحي لي أنشطة ممتعة لتعليم الكتابة في GS',
      'ما هي أبرز المهارات التي تحتاج إلى دعم في أقسامي؟',
      'كيف أتعامل تربوياً مع طفل يجد صعوبة في التركيز؟',
      'أعطيني أفكار أنشطة حركية وحسية لمستوى PS',
    ],
  },
  parent: {
    title: 'Sanabel AI — فضاء ولي الأمر',
    subtitle: 'مرافقك التربوي لفهم تطور طفلك ودعمه في المنزل',
    badgeClass: 'bg-[#047857] text-white',
    prompts: [
      'اشرح لي نتائج تقييم طفلي ونقاط قوته ببساطة',
      'ما هو تقرير غياب وحضور طفلي؟',
      'اقترح عليّ تمارين وأنشطة منزلية مناسبة لعمر طفلي',
      'كيفاش نعاون ولدي يحسّن القراءة والتركيز فـ الدار؟',
    ],
  },
  child: {
    title: 'Sanabel AI — فضاء الطفل الآمن 🌟',
    subtitle: 'حروف، أرقام، وألغاز تعليمية ممتعة وآمنة',
    badgeClass: 'bg-[#B8862D] text-white',
    prompts: [
      'هيا نلعب لعبة الحروف العربية 🔤',
      'علمني العدّ والأرقام بطريقة ممتعة 🔢',
      'أعطني لغزاً تربوياً جميلاً 🧩',
      'Jouons avec les lettres en français 🌟',
    ],
  },
};

export function SanabelAiWidget() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [spaceMode, setSpaceMode] = useState<AiSpaceMode>('parent');
  const [status, setStatus] = useState<AiStatusResponse | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const defaultMode: AiSpaceMode =
    user?.role === 'admin' ? 'admin' : user?.role === 'teacher' ? 'teacher' : 'parent';

  useEffect(() => {
    setSpaceMode(defaultMode);
  }, [defaultMode]);

  // محادثة مؤقتة في جلسة المتصفح فقط (Ephemeral sessionStorage — لا تُخزّن في Supabase)
  const sessionKey = user ? `sanabel_ai_ephemeral_${user.id}_${spaceMode}` : '';

  useEffect(() => {
    if (!sessionKey) {
      setMessages([]);
      return;
    }
    try {
      const raw = window.sessionStorage.getItem(sessionKey);
      setMessages(raw ? (JSON.parse(raw) as ChatMessage[]) : []);
    } catch {
      setMessages([]);
    }
  }, [sessionKey]);

  useEffect(() => {
    if (!sessionKey) return;
    try {
      window.sessionStorage.setItem(sessionKey, JSON.stringify(messages.slice(-20)));
    } catch {
      // ignore storage quota
    }
  }, [messages, sessionKey]);

  const loadStatus = useCallback(
    async (mode: AiSpaceMode) => {
      if (!user) return;
      try {
        const res = await apiRequest<AiStatusResponse>(
          `/api/ai/status?spaceMode=${encodeURIComponent(mode)}`
        );
        setStatus(res);
      } catch {
        // silent
      }
    },
    [user]
  );

  useEffect(() => {
    if (open) {
      void loadStatus(spaceMode);
    }
  }, [open, spaceMode, loadStatus]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, open]);

  if (!user) return null;

  const meta = SPACE_META[spaceMode];
  const canToggleChildMode =
    (user.role === 'parent' || user.role === 'admin') && (status?.allowChildMode ?? true);

  const handleNewChat = () => {
    setMessages([]);
    setError(null);
    if (sessionKey) {
      try {
        window.sessionStorage.removeItem(sessionKey);
      } catch {
        // ignore
      }
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore
    }
  };

  const sendQuestion = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || sending) return;
    setError(null);

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: clean,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const res = await apiRequest<{
        reply: string;
        spaceMode: AiSpaceMode;
        provider: string;
        usedDbContext?: boolean;
        remainingToday?: number;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          spaceMode,
          message: clean,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          usedDbContext: res.usedDbContext,
          provider: res.provider,
        },
      ]);
      if (res.remainingToday !== undefined) {
        setStatus((prev) => (prev ? { ...prev, remainingToday: res.remainingToday! } : prev));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر الحصول على إجابة من Sanabel AI.');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {/* زر التشغيل العائم الأنيق */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="فتح المساعد الذكي Sanabel AI"
          className="no-print fixed bottom-5 left-5 z-40 inline-flex cursor-pointer items-center gap-2.5 rounded-full border border-[#E8C97E]/70 bg-gradient-to-l from-[#7A1C32] via-[#5C1224] to-[#14161D] px-4 py-3 text-white shadow-[0_10px_28px_-6px_rgba(92,18,36,0.55)] transition hover:scale-105 hover:shadow-xl"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E8C97E]/20 text-[#E8C97E]">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="text-xs font-black tracking-wide">Sanabel AI</span>
        </button>
      )}

      {/* نافذة المحادثة المستقلة */}
      {open && (
        <div
          dir="rtl"
          className="no-print fixed inset-x-3 bottom-3 z-50 flex h-[82vh] max-h-[680px] flex-col overflow-hidden rounded-3xl border border-[#E4D4B7] bg-white shadow-2xl sm:inset-x-auto sm:bottom-5 sm:left-5 sm:w-[420px]"
        >
          {/* الترويسة الملكية */}
          <div className="bg-gradient-to-l from-[#7A1C32] via-[#5C1224] to-[#14161D] px-4 py-3.5 text-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-[#E8C97E]/60 bg-[#E8C97E]/15 text-[#E8C97E]">
                  {spaceMode === 'child' ? (
                    <Baby className="h-5 w-5" />
                  ) : (
                    <Sparkles className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="text-sm font-black leading-tight">{meta.title}</div>
                  <div className="mt-0.5 text-[10.5px] text-[#F3D89B]">{meta.subtitle}</div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleNewChat}
                  title="محادثة جديدة"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/20"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  title="إغلاق"
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* شريط التبديل الآمن لوضع الطفل + الرصيد اليومي */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-2 text-[10.5px]">
              <div className="flex items-center gap-1.5 text-white/85">
                <ShieldCheck className="h-3.5 w-3.5 text-[#E8C97E]" />
                <span>محادثة مؤقتة آمنة (لا تُخزّن في الخادم)</span>
              </div>
              {status && (
                <span className="rounded-full bg-white/15 px-2 py-0.5 font-bold text-[#F3D89B]">
                  المتبقي اليوم: {status.remainingToday}
                </span>
              )}
            </div>

            {canToggleChildMode && (
              <div className="mt-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setSpaceMode(defaultMode)}
                  className={`flex-1 cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
                    spaceMode !== 'child'
                      ? 'bg-[#E8C97E] text-[#14161D]'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {user.role === 'admin' ? 'فضاء الإدارة' : 'فضاء ولي الأمر'}
                </button>
                <button
                  type="button"
                  onClick={() => setSpaceMode('child')}
                  className={`flex-1 cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
                    spaceMode === 'child'
                      ? 'bg-[#E8C97E] text-[#14161D]'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  وضع الطفل الآمن 🌟
                </button>
              </div>
            )}
          </div>

          {/* جسم المحادثة */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-[#FFFDF9] p-4">
            {status && !status.enabled ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center text-xs font-bold text-amber-900">
                المساعد الذكي Sanabel AI متوقف مؤقتاً من طرف إدارة المؤسسة.
              </div>
            ) : messages.length === 0 ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-[#E4D4B7] bg-[#FAF6EE] p-3.5 text-xs leading-relaxed text-[#4b1024]">
                  <div className="font-black">مرحباً {user.fullName} 👋</div>
                  <p className="mt-1 text-slate-700">
                    {spaceMode === 'child'
                      ? 'أنا صديقك Sanabel AI! هيا نتعلم الحروف والأرقام ونحل ألغازاً ممتعة معاً 🌟'
                      : 'اطرح سؤالك بالعربية أو الدارجة المغربية أو الفرنسية، وسأجيبك اعتماداً على سياقك وصلاحياتك فقط.'}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-slate-500">أسئلة مقترحة:</div>
                  {meta.prompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => void sendQuestion(p)}
                      className="block w-full cursor-pointer rounded-xl border border-[#E4D4B7] bg-white px-3 py-2 text-right text-xs font-semibold text-[#5C1224] transition hover:border-[#7A1C32] hover:bg-[#FDF2F4]/60"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-start' : 'items-end'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                      m.role === 'user'
                        ? 'bg-[#7A1C32] text-white'
                        : 'border border-[#E4D4B7] bg-white text-slate-800 shadow-xs'
                    }`}
                  >
                    {m.content}
                  </div>
                  {m.role === 'assistant' && (
                    <div className="mt-1 flex items-center gap-2 px-1 text-[10px] text-slate-400">
                      <button
                        type="button"
                        onClick={() => void handleCopy(m.id, m.content)}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-[#7A1C32]"
                      >
                        {copiedId === m.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span className="text-emerald-700">تم النسخ</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>نسخ</span>
                          </>
                        )}
                      </button>
                      {m.usedDbContext && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-700">
                          بيانات فعلية
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-2 rounded-2xl border border-[#E4D4B7] bg-[#FAF6EE] px-3.5 py-2.5 text-xs font-bold text-[#5C1224]">
                <Loader2 className="h-4 w-4 animate-spin text-[#7A1C32]" />
                <span>Sanabel AI يحضّر الإجابة...</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {error}
              </div>
            )}
          </div>

          {/* حقل الإرسال */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="flex items-center gap-2 border-t border-[#E4D4B7] bg-white p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending || Boolean(status && !status.enabled)}
              placeholder={
                spaceMode === 'child'
                  ? 'اكتب سؤالك هنا يا بطل...'
                  : 'اكتب سؤالك (عربي، دارجة، أو فرنسي)...'
              }
              className="flex-1 rounded-xl border border-[#D9C39E] bg-[#FFFDF9] px-3 py-2 text-xs text-slate-900 focus:border-[#7A1C32] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim() || Boolean(status && !status.enabled)}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#7A1C32] text-white transition hover:bg-[#5C1224] disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
