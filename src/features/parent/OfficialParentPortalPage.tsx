import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Download,
  GraduationCap,
  Heart,
  Home,
  Lightbulb,
  Printer,
  Send,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../../data/apiClient';
import { useAuth } from '../../application/AuthContext';
import { useSyncStatus } from '../../application/useSyncStatus';
import { SyncStatusBadge } from '../../components/ui/SyncStatusBadge';
import {
  getValidationStatusMeta,
  SPECIALTIES,
  type ParentPortalResponse,
  type ParentReaction,
} from '../../domain/officialTypes';
import {
  getLocalizedStatusMeta,
  getSpecialtyLocale,
  pickDomainTitle,
  pickSkillTitle,
} from '../../domain/specialtyLocale';
import {
  downloadChildSkillsPassportPdfDirect,
  downloadOfficialChildReportPdfDirect,
  printOfficialChildReport,
} from '../reports/officialPdfBuilder';
import { ChildrenDuasSection } from '../duas/ChildrenDuasSection';
import { ChildCertificatesSection } from '../certificates/ChildCertificatesSection';
import { ChildPedagogicalInsights } from './ChildPedagogicalInsights';
import { ChildTalentSpotlight } from './ChildTalentSpotlight';
import { ChildMilestonesCard } from './ChildMilestonesCard';
import { ChildAbsenceSummaryCard } from '../../components/ui/ChildAbsenceSummaryCard';
import { AssessmentReleaseCountdown } from './AssessmentReleaseCountdown';
import { AnnouncementsBanner } from '../announcements/AnnouncementsBanner';
import { OfficialInstitutionStamp } from '../../components/ui/OfficialInstitutionStamp';
import { Button } from '../../components/ui/Primitives';

const WELCOME_QUOTES = [
  'إن متابعة خطوات طفلك الصغيرة اليوم هي استثمار في نجاحه الكبير غداً. معاً نرافق طفلك في رحلة التعلم والنمو والتميز.',
  'حضورك واهتمامك بمسار طفلك يمنحانه الثقة والطمأنينة ليتألق في كل مرحلة من مراحله التعليمية.',
  'الشراكة الصادقة بين الأسرة والمؤسسة هي أجمل هدية نقدمها لأطفالنا لبناء شخصية متوازنة ومحبّة للتعلم.',
];

const REACTION_OPTIONS: Array<{
  value: ParentReaction;
  emoji: string;
  label: string;
}> = [
  { value: 'happy', emoji: '😊', label: 'سعيد وراضٍ' },
  { value: 'grateful', emoji: '❤️', label: 'أشكركم على مجهوداتكم' },
  { value: 'neutral', emoji: '😐', label: 'محايد' },
  { value: 'concerned', emoji: '😟', label: 'قلق بشأن النتائج' },
];

export function OfficialParentPortalPage() {
  const { user, notify } = useAuth();
  const [data, setData] = useState<ParentPortalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [childId, setChildId] = useState('');
  const [schoolYearId, setSchoolYearId] = useState('');
  const [periodId, setPeriodId] = useState('');
  const [uiLang, setUiLang] = useState<'ar' | 'fr'>('ar');
  const [fontScale, setFontScale] = useState<'normal' | 'large' | 'xlarge'>('normal');
  const [activeTab, setActiveTab] = useState<
    'overview' | 'evaluation' | 'certificates' | 'absences' | 'duas_home'
  >('overview');
  const [expandedSpecialties, setExpandedSpecialties] = useState<Record<string, boolean>>({});
  const isFr = uiLang === 'fr';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prev = document.documentElement.style.fontSize;
    document.documentElement.style.fontSize =
      fontScale === 'xlarge' ? '120%' : fontScale === 'large' ? '110%' : '';
    return () => {
      document.documentElement.style.fontSize = prev;
    };
  }, [fontScale]);

  // رسالة ترحيبية شخصية تظهر عند الدخول ويمكن إغلاقها دون تكرار مزعج
  const welcomeStorageKey = `sanabel_welcome_dismissed_${user?.id || 'parent'}`;
  const [showWelcome, setShowWelcome] = useState(() => {
    try {
      return window.sessionStorage.getItem(welcomeStorageKey) !== '1';
    } catch {
      return true;
    }
  });
  const quoteIndex = useMemo(() => {
    const seed = (user?.id || 'a').charCodeAt(0) + new Date().getDate();
    return seed % WELCOME_QUOTES.length;
  }, [user?.id]);

  // تفاعل ولي الأمر الاختياري مع الاستمارة
  const [reaction, setReaction] = useState<ParentReaction | ''>('');
  const [comment, setComment] = useState('');
  const [savingFeedback, setSavingFeedback] = useState(false);

  const dismissWelcome = () => {
    setShowWelcome(false);
    try {
      window.sessionStorage.setItem(welcomeStorageKey, '1');
    } catch {
      // ignore
    }
  };

  const fetchPortal = useCallback(
    async (c?: string, y?: string, p?: string, silent = false) => {
      try {
        if (!silent) {
          setLoading(true);
          setError(null);
        }
        const params = new URLSearchParams();
        if (c) params.set('childId', c);
        if (y) params.set('schoolYearId', y);
        if (p) params.set('periodId', p);
        const qs = params.toString();
        const res = await apiRequest<ParentPortalResponse>(
          `/api/parent/portal${qs ? `?${qs}` : ''}`
        );
        setData(res);
        if (res.selectedChild) setChildId(res.selectedChild.id);
        if (res.selectedSchoolYearId) setSchoolYearId(res.selectedSchoolYearId);
        if (res.selectedPeriodId) setPeriodId(res.selectedPeriodId);
        if (!silent) {
          setReaction(res.feedback?.reaction || '');
          setComment(res.feedback?.comment || '');
        }
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'تعذّر تحميل الاستمارة.');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    void fetchPortal();
  }, [fetchPortal]);

  const { syncState, lastSyncedAt, syncNow } = useSyncStatus(
    () =>
      fetchPortal(
        childId || undefined,
        schoolYearId || undefined,
        periodId || undefined,
        true
      ),
    { intervalMs: 60_000, minFocusGapMs: 30_000 }
  );

  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingPassport, setDownloadingPassport] = useState(false);

  const handleDownloadPdf = async () => {
    if (!data || downloadingPdf) return;
    if (!data.generalSummary?.hasAnyEvaluation) {
      notify('لم ترسل الإدارة أي استمارة تقييم لهذه الفترة بعد للتحميل.', 'warning');
      return;
    }
    try {
      setDownloadingPdf(true);
      const ok = await downloadOfficialChildReportPdfDirect(data);
      if (ok) {
        notify('تم تنزيل استمارة تقييم طفلكم بصيغة PDF بنجاح.');
      } else {
        notify('تعذّر إنشاء ملف PDF للتقرير.', 'error');
      }
    } catch {
      notify('تعذّر تنزيل ملف PDF مباشرة. يمكنك استخدام زر الطباعة.', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadPassportPdf = async () => {
    if (!data?.selectedChild) return;
    try {
      setDownloadingPassport(true);
      const ok = await downloadChildSkillsPassportPdfDirect(data);
      if (ok) {
        notify(
          isFr
            ? 'Passeport des compétences PDF téléchargé avec succès.'
            : 'تم تنزيل جواز مهارات السنابل بصيغة PDF بنجاح.'
        );
      }
    } catch {
      notify(
        isFr ? 'Impossible de générer le passeport PDF.' : 'تعذّر إنشاء جواز المهارات PDF.',
        'error'
      );
    } finally {
      setDownloadingPassport(false);
    }
  };

  const handlePrintPdf = () => {
    if (!data) return;
    if (!data.generalSummary?.hasAnyEvaluation) {
      notify('لم ترسل الإدارة أي استمارة تقييم لهذه الفترة بعد للطباعة.', 'warning');
      return;
    }
    const opened = printOfficialChildReport(data);
    if (!opened) {
      notify('يرجى السماح بالنوافذ المنبثقة لطباعة الاستمارة.', 'warning');
    }
  };

  const handleSaveFeedback = async (nextReaction?: ParentReaction) => {
    const chosen = nextReaction || reaction;
    if (!chosen || !data?.selectedChild || !data.selectedPeriodId) return;
    try {
      setSavingFeedback(true);
      await apiRequest('/api/parent/feedback', {
        method: 'POST',
        body: JSON.stringify({
          childId: data.selectedChild.id,
          schoolYearId: data.selectedSchoolYearId,
          periodId: data.selectedPeriodId,
          reaction: chosen,
          comment,
        }),
      });
      setReaction(chosen);
      notify('شكراً لمشاركتنا انطباعكم — تم حفظ تفاعلكم بنجاح.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حفظ التفاعل.', 'error');
    } finally {
      setSavingFeedback(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="px-4 py-12 text-center text-sm text-sage-700">
        جاري تحميل استمارة تقييم مكتسبات الطفل...
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm font-bold text-red-800">{error || 'حدث خطأ.'}</p>
          <Button className="mt-4" onClick={() => fetchPortal()}>
            إعادة المحاولة
          </Button>
        </div>
      </div>
    );
  }
  if (!data.selectedChild) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center text-sm text-sage-700">
        لم يتم ربط أي طفل بهذا الحساب بعد. يرجى التواصل مع إدارة المؤسسة.
      </div>
    );
  }

  const child = data.selectedChild;
  const sum = data.generalSummary;
  const comp = data.periodComparison;
  const hasMultiPeriod =
    comp && comp.periodSnapshots.filter((s) => s.evaluatedCount > 0).length >= 2;
  const initials = child.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0])
    .join('');

  const toggleSpecialtyCard = (spCode: string) => {
    setExpandedSpecialties((prev) => ({
      ...prev,
      [spCode]: prev[spCode] === false ? true : false,
    }));
  };

  const certificatesCount = data.certificates?.length ?? 0;
  const absenceDays = data.absenceSummary?.totalDays ?? 0;
  const progressPct = sum?.overallProgressPercent ?? 0;

  const homePlanSteps: string[] = [];
  if (sum?.skillsNeedingSupport?.length) {
    sum.skillsNeedingSupport.slice(0, 2).forEach((sk) => {
      homePlanSteps.push(
        sk.supportTipAr
          ? `${sk.titleAr}: ${sk.supportTipAr}`
          : `تخصيص 10 دقائق يومياً للعب التربوي حول مهارة «${sk.titleAr}» بأسلوب مشجّع.`
      );
    });
  }
  if (homePlanSteps.length < 3 && sum?.skillsInTraining?.length) {
    sum.skillsInTraining.slice(0, 3 - homePlanSteps.length).forEach((sk) => {
      homePlanSteps.push(
        sk.supportTipAr
          ? `${sk.titleAr}: ${sk.supportTipAr}`
          : `مراجعة ممتعة لمهارة «${sk.titleAr}» مع تعزيز ثقة الطفل بنفسه.`
      );
    });
  }
  if (homePlanSteps.length === 0) {
    homePlanSteps.push(
      isFr
        ? 'Lire une petite histoire illustrée 10 minutes chaque soir avec votre enfant.'
        : 'قراءة قصة مصوّرة قصيرة لمدة 10 دقائق يومياً ومناقشة صورها مع الطفل.',
      isFr
        ? 'Encourager le coloriage, le découpage sécurisé et le comptage par le jeu.'
        : 'تشجيع الطفل على التلوين والتخطيط والعدّ بأدوات المنزل اليومية.',
      isFr
        ? 'Valoriser chaque petit effort et utiliser le mode Enfant de Sanabel AI.'
        : 'الاحتفاء بكل خطوة صغيرة وتجربة «وضع الطفل الآمن» في Sanabel AI للألعاب التعليمية.'
    );
  }

  const navTabs: Array<{
    id: 'overview' | 'evaluation' | 'certificates' | 'absences' | 'duas_home';
    labelAr: string;
    labelFr: string;
    icon: typeof Home;
    badge?: string | number;
  }> = [
    { id: 'overview', labelAr: 'الرئيسية', labelFr: 'Accueil', icon: Home },
    { id: 'evaluation', labelAr: 'التقييم', labelFr: 'Évaluation', icon: BookOpen },
    {
      id: 'certificates',
      labelAr: 'الشهادات',
      labelFr: 'Certificats',
      icon: Award,
      badge: certificatesCount > 0 ? certificatesCount : undefined,
    },
    {
      id: 'absences',
      labelAr: 'الغياب',
      labelFr: 'Absences',
      icon: CalendarDays,
      badge: absenceDays > 0 ? `${absenceDays}ي` : undefined,
    },
    { id: 'duas_home', labelAr: 'الأدعية والانطباع', labelFr: 'Invocations', icon: Heart },
  ];

  return (
    <main
      dir={isFr ? 'ltr' : 'rtl'}
      lang={isFr ? 'fr' : 'ar'}
      className="mx-auto max-w-4xl px-3 py-5 pb-24 sm:px-6 sm:pb-10"
    >
      <AnnouncementsBanner />

      {data.children.length > 1 && (
        <div className="no-print mb-4 flex flex-wrap gap-2">
          {data.children.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => fetchPortal(c.id, schoolYearId, periodId)}
              className={`cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                c.id === child.id
                  ? 'border-[#7A1C32] bg-[#7A1C32] text-white shadow-xs'
                  : 'border-[#E4D4B7] bg-white text-[#5C1224] hover:bg-[#FAF6EE]'
              }`}
            >
              {c.fullName} ({c.classCode})
            </button>
          ))}
        </div>
      )}

      {/* بطاقة هوية الطفل الملكية (Hero Card) + المؤشرات السريعة + اختيار الفترة */}
      <section className="overflow-hidden rounded-3xl border border-[#E4D4B7] bg-white shadow-[0_8px_28px_-12px_rgba(92,18,36,0.2)]">
        <div className="h-2 bg-gradient-to-l from-[#7A1C32] via-[#B8862D] via-55% via-[#047857] to-[#14161D]" />
        <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            {child.photoUrl ? (
              <img
                src={child.photoUrl}
                alt={child.fullName}
                className="h-16 w-16 rounded-2xl border-2 border-[#E4D4B7] object-cover shadow-xs"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#E8C97E]/80 bg-gradient-to-br from-[#FDF2F4] to-[#FAF6EE] text-lg font-extrabold text-[#5C1224]">
                {initials || 'ط'}
              </div>
            )}
            <div>
              <div className="text-[11px] font-bold text-[#8F641B]">
                {isFr
                  ? "Espace Parent — Institution Al-Sanabel"
                  : 'فضاء ولي الأمر — مؤسسة السنابل للتعليم الأولي'}
              </div>
              <h1 className="text-xl font-black text-[#5C1224]">
                {child.fullName}
              </h1>
              <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                <span
                  className="inline-flex items-center gap-1 rounded-lg bg-[#FAF6EE] px-2.5 py-1 font-semibold text-[#5C1224]"
                  dir="ltr"
                >
                  <GraduationCap className="h-3.5 w-3.5 text-[#7A1C32]" />
                  {child.levelNameFr}
                </span>
                <span
                  className="rounded-lg border border-[#E4D4B7] bg-white px-2.5 py-1 font-bold text-[#5C1224]"
                  dir="ltr"
                >
                  {child.classCode}
                </span>
                <SyncStatusBadge
                  syncState={syncState}
                  lastSyncedAt={lastSyncedAt}
                  onSyncNow={() => void syncNow()}
                />
                <span
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800"
                  dir="ltr"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  {data.activeSchoolYear.label}
                </span>
              </div>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-sage-200 bg-sage-50 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setUiLang('ar')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${
                  !isFr ? 'bg-[#7A1C32] text-white' : 'text-slate-600 hover:text-emerald-deep'
                }`}
              >
                العربية
              </button>
              <button
                type="button"
                onClick={() => setUiLang('fr')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${
                  isFr ? 'bg-[#1E3A8A] text-white' : 'text-slate-600 hover:text-emerald-deep'
                }`}
              >
                Français
              </button>
            </div>
            <div
              className="inline-flex items-center rounded-xl border border-sage-200 bg-sage-50 p-0.5 text-[11px] font-extrabold"
              title={isFr ? 'Taille du texte' : 'تكبير أو تصغير حجم الخط'}
            >
              <button
                type="button"
                onClick={() => setFontScale('normal')}
                className={`cursor-pointer rounded-lg px-2 py-1 transition ${
                  fontScale === 'normal'
                    ? 'bg-emerald-deep text-white'
                    : 'text-slate-600 hover:text-emerald-deep'
                }`}
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setFontScale('large')}
                className={`cursor-pointer rounded-lg px-2 py-1 transition ${
                  fontScale === 'large'
                    ? 'bg-emerald-deep text-white'
                    : 'text-slate-600 hover:text-emerald-deep'
                }`}
              >
                A
              </button>
              <button
                type="button"
                onClick={() => setFontScale('xlarge')}
                className={`cursor-pointer rounded-lg px-2 py-1 transition ${
                  fontScale === 'xlarge'
                    ? 'bg-emerald-deep text-white'
                    : 'text-slate-600 hover:text-emerald-deep'
                }`}
              >
                A+
              </button>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleDownloadPdf()}
              disabled={downloadingPdf}
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {downloadingPdf
                  ? isFr
                    ? 'Préparation PDF...'
                    : 'جارٍ إعداد PDF...'
                  : isFr
                    ? 'Télécharger PDF'
                    : 'تحميل الاستمارة PDF'}
              </span>
            </Button>
            <Button
              variant="gold"
              size="sm"
              onClick={() => void handleDownloadPassportPdf()}
              disabled={downloadingPassport}
              title={
                isFr
                  ? 'Télécharger le Passeport des Compétences (PDF souvenir)'
                  : 'تنزيل جواز مهارات السنابل التذكاري بصيغة PDF'
              }
            >
              <Award className="h-3.5 w-3.5" />
              <span>
                {downloadingPassport
                  ? isFr
                    ? 'Préparation...'
                    : 'جارٍ الإعداد...'
                  : isFr
                    ? 'Passeport PDF'
                    : 'جواز المهارات PDF'}
              </span>
            </Button>
            <Button variant="outline" size="sm" onClick={handlePrintPdf}>
              <Printer className="h-3.5 w-3.5" />
              <span>{isFr ? 'Imprimer' : 'طباعة'}</span>
            </Button>
          </div>
        </div>

        <div className="no-print space-y-3 border-t border-sage-100 bg-sage-50/40 p-4">
          {data.schoolYears && data.schoolYears.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-emerald-deep">
                السنة الدراسية (Année scolaire):
              </span>
              {data.schoolYears.map((sy) => (
                <button
                  key={sy.id}
                  type="button"
                  onClick={() => fetchPortal(childId, sy.id, undefined)}
                  className={`cursor-pointer rounded-xl border px-3 py-1 font-mono text-xs font-bold ${
                    sy.id === data.selectedSchoolYearId
                      ? 'border-emerald-brand bg-emerald-brand text-white'
                      : 'border-sage-200 bg-white text-slate-700'
                  }`}
                >
                  {sy.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {data.periods.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => fetchPortal(childId, schoolYearId, p.id)}
                className={`cursor-pointer rounded-xl border px-3.5 py-2 text-right transition ${
                  p.id === data.selectedPeriodId
                    ? 'border-emerald-brand bg-emerald-brand text-white shadow-xs'
                    : 'border-sage-200 bg-white text-slate-800 hover:bg-sage-50'
                }`}
              >
                <div className="text-xs font-bold">{p.nameAr}</div>
                <div className="text-[11px] opacity-85" dir="ltr">
                  {p.nameFr}
                </div>
              </button>
            ))}
          </div>

          {/* 3 مؤشرات سريعة في نظرة واحدة */}
          <div className="grid grid-cols-3 gap-2.5 border-t border-[#efe4d6] pt-3">
            <button
              type="button"
              onClick={() => setActiveTab('evaluation')}
              className="cursor-pointer rounded-2xl border border-[#E4D4B7] bg-white p-3 text-center transition hover:border-[#047857]"
            >
              <div className="text-[10.5px] font-bold text-slate-500">
                {isFr ? 'Progression' : 'نسبة التقدم'}
              </div>
              <div className="mt-0.5 text-lg font-black text-[#047857] tabular-nums">
                {sum?.hasAnyEvaluation ? `${progressPct}%` : '—'}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('absences')}
              className="cursor-pointer rounded-2xl border border-[#E4D4B7] bg-white p-3 text-center transition hover:border-[#7A1C32]"
            >
              <div className="text-[10.5px] font-bold text-slate-500">
                {isFr ? 'Absences' : 'أيام الغياب'}
              </div>
              <div className="mt-0.5 text-lg font-black text-[#7A1C32] tabular-nums">
                {absenceDays} <span className="text-[10px] font-bold">{isFr ? 'j' : 'يوم'}</span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('certificates')}
              className="cursor-pointer rounded-2xl border border-[#E4D4B7] bg-white p-3 text-center transition hover:border-[#B8862D]"
            >
              <div className="text-[10.5px] font-bold text-slate-500">
                {isFr ? 'Certificats' : 'الشهادات'}
              </div>
              <div className="mt-0.5 text-lg font-black text-[#8F641B] tabular-nums">
                {certificatesCount}
              </div>
            </button>
          </div>

          {/* شريط التبويبات الرئيسي (للحاسوب واللوحي) */}
          <div className="no-print hidden grid-cols-5 gap-1.5 border-t border-[#efe4d6] pt-3 sm:grid">
            {navTabs.map((t) => {
              const Icon = t.icon;
              const isAct = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                    isAct
                      ? 'border-[#7A1C32] bg-[#7A1C32] text-white shadow-xs'
                      : 'border-[#E4D4B7] bg-white text-[#5C1224] hover:bg-[#FAF6EE]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{isFr ? t.labelFr : t.labelAr}</span>
                  {t.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                        isAct ? 'bg-white/20 text-white' : 'bg-[#FDF2F4] text-[#7A1C32]'
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ========================== تبويب الرئيسية ========================== */}
      {activeTab === 'overview' && (
        <div className="mt-5 space-y-5">
          <AssessmentReleaseCountdown
            uiLang={uiLang}
            hasPublishedReport={Boolean(data.generalSummary?.hasAnyEvaluation)}
            childName={child.fullName}
          />
          <ChildMilestonesCard
            institution={data.institution}
            childName={child.fullName}
            classCode={child.classCode}
            levelNameFr={child.levelNameFr}
            schoolYearLabel={data.activeSchoolYear.label}
            massarCode={child.massarCode}
            birthDate={child.birthDate}
            birthPlace={child.birthPlace}
            gender={child.gender}
            uiLang={uiLang}
          />
          <ChildTalentSpotlight
            childId={child.id}
            childName={child.fullName}
            insights={data.pedagogicalInsights}
            quranMemorizedCount={sum?.quranSummary?.memorizedCount ?? 0}
            quranEvaluatedCount={sum?.quranSummary?.evaluatedCount ?? 0}
            uiLang={uiLang}
          />

          {showWelcome && (
            <section className="no-print relative overflow-hidden rounded-2xl border border-[#E4D4B7] bg-gradient-to-l from-[#FDF2F4] via-[#FAF7F0] to-[#FBF4E4] p-5 shadow-xs">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-l from-[#7A1C32] via-[#B8862D] to-[#5B21B6]"
              />
              <button
                type="button"
                onClick={dismissWelcome}
                aria-label="إغلاق الرسالة الترحيبية"
                className="absolute top-3 left-3 cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-white hover:text-emerald-deep"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E8C97E]/50 bg-gradient-to-br from-[#7A1C32] to-[#5C1224] text-[#FAF7F0] shadow-xs">
                  <Heart className="h-5 w-5 text-[#E8C97E]" />
                </div>
                <div className="pl-6">
                  <h2 className="text-sm font-extrabold text-[#5C1224] sm:text-base">
                    {isFr ? `Bienvenue, ${user?.fullName} !` : `مرحباً بك، ${user?.fullName}!`}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#14161D]/85">
                    يسعدنا وجودك معنا لمتابعة مسار طفلك{' '}
                    <strong className="text-[#7A1C32]">{child.fullName}</strong>.{' '}
                    {WELCOME_QUOTES[quoteIndex]}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* خطة الأسبوع المنزلية التلقائية (10 دقائق يومياً) */}
          <section className="rounded-2xl border border-[#E4D4B7] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#5C1224]">
                <Lightbulb className="h-4 w-4 text-[#B8862D]" />
                <span>
                  {isFr
                    ? 'Plan maison de la semaine (10 min / jour)'
                    : 'خطة الأسبوع المنزلية المقترحة (10 دقائق يومياً)'}
                </span>
              </h2>
              <span className="rounded-full bg-[#FAF6EE] px-2.5 py-0.5 text-[10px] font-bold text-[#8F641B]">
                {isFr ? 'Conseils personnalisés' : 'توصيات مبسّطة'}
              </span>
            </div>
            <ul className="mt-3 space-y-2 text-xs text-slate-700">
              {homePlanSteps.slice(0, 3).map((step, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl border border-[#efe4d6] bg-[#FFFDF9] px-3 py-2.5"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#7A1C32] text-[10px] font-black text-white">
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ul>
          </section>

      {/* الملخص العام */}
      {sum && (
        <section id="parent-summary" className="scroll-mt-20 rounded-2xl border border-sage-200 bg-sage-50/70 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-emerald-deep">
            <Sparkles className="h-4 w-4 text-emerald-brand" />
            ملخص عام عن مكتسبات طفلكم
          </h2>
          {!sum.hasAnyEvaluation ? (
            <p className="mt-2 text-xs text-slate-600">
              لم ترسل الإدارة أي استمارة تقييم لهذه الفترة بعد. ستظهر الاستمارة هنا تلقائياً فور مصادقة الإدارة عليها وإرسالها إليكم.
            </p>
          ) : (
            <div className="mt-3 space-y-3 text-xs text-slate-800">
              {sum.totalEvaluatedSkills > 0 && (
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full border border-[#6EE7B7] bg-[#ECFDF5] px-3 py-1 font-bold text-[#047857]">
                    مكتسب: {sum.acquiredCount}
                  </span>
                  <span className="rounded-full border border-[#E8C97E] bg-[#FBF4E4] px-3 py-1 font-bold text-[#8F641B]">
                    في طور الاكتساب: {sum.inProgressCount}
                  </span>
                  <span className="rounded-full border border-[#FDA4AF] bg-[#FFF1F2] px-3 py-1 font-bold text-[#7A1C32]">
                    غير مكتسب: {sum.notAcquiredCount}
                  </span>
                  <span className="rounded-full border border-[#E4D4B7] bg-[#FAF7F0] px-3 py-1 font-bold text-[#14161D]">
                    نسبة التقدم: {sum.overallProgressPercent}%
                  </span>
                </div>
              )}
              {sum.totalEvaluatedSkills > 0 && (
                <p className="text-[11px] text-slate-500">
                  {sum.calculationExplanation}
                </p>
              )}
              {sum.progressingDomains.length > 0 && (
                <div>
                  <strong className="text-emerald-deep">
                    مجالات يظهر فيها الطفل تقدماً:
                  </strong>
                  <ul className="mt-1 list-disc pr-5">
                    {sum.progressingDomains.map((d) => (
                      <li key={d.id}>
                        {d.titleAr} ({d.acquiredCount} من {d.evaluatedCount} مهارة مكتسبة)
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {sum.domainsNeedingSupport.length > 0 && (
                <div>
                  <strong className="text-emerald-deep">
                    مجالات تحتاج إلى دعم:
                  </strong>
                  <ul className="mt-1 list-disc pr-5">
                    {sum.domainsNeedingSupport.map((d) => (
                      <li key={d.id}>{d.titleAr}</li>
                    ))}
                  </ul>
                </div>
              )}
              {sum.quranSummary.evaluatedCount > 0 && (
                <p>
                  <strong className="text-emerald-deep">القرآن الكريم:</strong>{' '}
                  حفظ وأتقن {sum.quranSummary.memorizedCount} سورة، وفي طور حفظ{' '}
                  {sum.quranSummary.inProgressCount} سورة، ولم يحفظ بعد{' '}
                  {sum.quranSummary.notMemorizedCount} سورة.
                </p>
              )}
              {sum.familyRecommendations.length > 0 && (
                <div className="rounded-xl border border-sage-200 bg-white p-3">
                  <strong className="flex items-center gap-1 text-emerald-deep">
                    <Lightbulb className="h-3.5 w-3.5 text-sage-600" />
                    توصيات عملية للأسرة
                  </strong>
                  <ul className="mt-1 list-disc pr-5">
                    {sum.familyRecommendations.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}
        </div>
      )}

      {/* ========================== تبويب الشهادات ========================== */}
      {activeTab === 'certificates' && (
      <div id="parent-certificates" className="no-print mt-5 scroll-mt-20">
        {(data.certificates && data.certificates.length > 0) ||
        (data.certificateHistory && data.certificateHistory.length > 0) ? (
          <ChildCertificatesSection
            institution={data.institution}
            childName={child.fullName}
            levelNameFr={child.levelNameFr}
            classCode={child.classCode}
            schoolYearLabel={data.activeSchoolYear.label}
            periodLabelAr={
              data.periods.find((p) => p.id === data.selectedPeriodId)?.nameAr || ''
            }
            periodLabelFr={
              data.periods.find((p) => p.id === data.selectedPeriodId)?.nameFr || ''
            }
            certificates={data.certificates || []}
            certificateHistory={data.certificateHistory}
            onNotify={(msg, tone) => notify(msg, tone)}
          />
        ) : (
          <section className="mt-5 rounded-2xl border border-dashed border-sage-300 bg-white p-5 text-center">
            <Award className="mx-auto h-7 w-7 text-sage-400" />
            <h2 className="mt-2 text-sm font-bold text-emerald-deep">
              شهادة الطفل التقديرية لهذه الدورة
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              ستظهر الشهادة التربوية الخاصة بطفلكم هنا تلقائياً فور مصادقة الإدارة على استمارة التقييم وإرسالها إليكم.
            </p>
          </section>
        )}
      </div>
      )}

      {/* ========================== تبويب الغياب ========================== */}
      {activeTab === 'absences' && (
        <div className="mt-5 space-y-4">
          <ChildAbsenceSummaryCard summary={data.absenceSummary} lang={uiLang} />
        </div>
      )}

      {/* ========================== تبويب الاستمارة والتقييم ========================== */}
      {activeTab === 'evaluation' && (
      <div className="mt-5 space-y-5">
      {/* الرؤى التربوية: رادار المجالات الثمانية + جاهزية GS للابتدائي + خطة الدعم المنزلية */}
      <ChildPedagogicalInsights
        insights={data.pedagogicalInsights}
        childName={child.fullName}
        uiLang={uiLang}
      />

      {/* رحلة تطور الطفل بين الدورتين عند توفر أكثر من فترة مقوّمة */}
      {hasMultiPeriod && comp && (() => {
        const evalSnaps = comp.periodSnapshots.filter((s) => s.evaluatedCount > 0);
        const firstSnap = evalSnaps[0];
        const latestSnap = evalSnaps[evalSnaps.length - 1];
        const deltaPct =
          firstSnap && latestSnap
            ? latestSnap.progressPercent - firstSnap.progressPercent
            : 0;
        return (
        <section className="mt-4 overflow-hidden rounded-2xl border border-[#E4D4B7] bg-white shadow-xs">
          <div className="h-1.5 bg-gradient-to-l from-[#047857] via-[#B8862D] to-[#7A1C32]" />
          <div className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#5C1224]">
              <TrendingUp className="h-4 w-4 text-[#047857]" />
              <span>
                {isFr
                  ? 'Parcours de progression entre les périodes'
                  : 'رحلة تطور مكتسبات طفلكم بين الدورتين'}
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold">
              {deltaPct > 0 && (
                <span className="rounded-full border border-[#6EE7B7] bg-[#ECFDF5] px-3 py-0.5 text-[#047857]">
                  +{deltaPct}% {isFr ? 'de progression' : 'تحسّن ملحوظ'}
                </span>
              )}
              {comp.newlyAcquired.length > 0 && (
                <span className="rounded-full border border-[#E8C97E] bg-[#FBF4E4] px-3 py-0.5 text-[#8F641B]">
                  ★ {comp.newlyAcquired.length}{' '}
                  {isFr ? 'nouvelles compétences acquises' : 'مهارة جديدة أتقنها الطفل'}
                </span>
              )}
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {comp.periodSnapshots.map((ps) => (
              <div
                key={ps.periodId}
                className="rounded-xl border border-[#E4D4B7] bg-[#FAF6EE]/70 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#5C1224]" dir="ltr">
                    {ps.nameFr}
                  </span>
                  {ps.evaluatedCount > 0 && (
                    <span className="font-black text-[#047857] tabular-nums">
                      {ps.progressPercent}%
                    </span>
                  )}
                </div>
                {ps.evaluatedCount === 0 ? (
                  <p className="mt-1 text-[11px] text-slate-400">لم تُقوَّم بعد</p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full bg-gradient-to-l from-[#065F46] to-[#10B981]"
                        style={{ width: `${ps.progressPercent}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-600">
                      مكتسب: {ps.acquiredCount} • في طور: {ps.inProgressCount} • غير مكتسب: {ps.notAcquiredCount}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            {comp.newlyAcquired.length > 0 && (
              <div className="rounded-xl border border-[#86efac] bg-[#dcfce7]/50 p-3">
                <strong className="text-[#15803d]">
                  مهارات أصبحت مكتسبة ({comp.newlyAcquired.length}):
                </strong>
                <ul className="mt-1 list-disc pr-4 text-slate-800">
                  {comp.newlyAcquired.slice(0, 6).map((s) => (
                    <li key={s.skillId}>{s.title}</li>
                  ))}
                </ul>
              </div>
            )}
            {comp.improvedToInProgress.length > 0 && (
              <div className="rounded-xl border border-[#fdba74] bg-[#ffedd5]/50 p-3">
                <strong className="text-[#c2410c]">
                  مهارات انتقلت إلى طور الاكتساب ({comp.improvedToInProgress.length}):
                </strong>
                <ul className="mt-1 list-disc pr-4 text-slate-800">
                  {comp.improvedToInProgress.slice(0, 6).map((s) => (
                    <li key={s.skillId}>{s.title}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          </div>
        </section>
        );
      })()}

      {/* المحاور المقوّمة بلغة كل تخصص واتجاهه الصحيح (بطاقات قابلة للطيّ) */}
      <div id="parent-evaluation-details" className="mt-5 scroll-mt-20 space-y-4">
        {SPECIALTIES.map((sp) => {
          const section = data.sections.find((s) => s.specialty === sp.code);
          if (!section || section.domains.length === 0) return null;
          const loc = getSpecialtyLocale(sp.code);
          const isPureEnglish = sp.code === 'Anglais';
          const statusMeta = getValidationStatusMeta(section.validationStatus);
          const isSectionOpen = expandedSpecialties[sp.code] !== false;
          const sentDateLabel = section.sentToParentAt
            ? new Date(section.sentToParentAt).toLocaleDateString('ar-MA', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })
            : null;
          const evalDateLabel = section.updatedAt
            ? new Date(section.updatedAt).toLocaleDateString('ar-MA', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })
            : null;

          return (
            <section key={sp.code} dir={loc.dir} lang={loc.lang} className="space-y-3">
              <button
                type="button"
                onClick={() => toggleSpecialtyCard(sp.code)}
                className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 rounded-2xl bg-gradient-to-l from-[#7A1C32] via-[#5C1224] to-[#14161D] px-4 py-3 text-white shadow-xs transition hover:opacity-95"
              >
                <h2 className="flex items-center gap-2 text-sm font-extrabold">
                  <BookOpen className="h-4 w-4 text-[#E8C97E]" />
                  {loc.sectionTitle}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  {section.teacherName && (
                    <span className="flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5">
                      <UserCheck className="h-3.5 w-3.5" />
                      {loc.teacherLabel}: {section.teacherName}
                    </span>
                  )}
                  {evalDateLabel && (
                    <span className="hidden rounded-full bg-white/15 px-2.5 py-0.5 sm:inline">
                      تاريخ التقييم: {evalDateLabel}
                    </span>
                  )}
                  {sentDateLabel && (
                    <span className="hidden rounded-full bg-white/20 px-2.5 py-0.5 font-semibold sm:inline">
                      وصلت بتاريخ: {sentDateLabel}
                    </span>
                  )}
                  <span className="rounded-full bg-[#E8C97E] px-2.5 py-0.5 font-black text-[#14161D]">
                    {statusMeta.labelAr}
                  </span>
                  {isSectionOpen ? (
                    <ChevronUp className="h-4 w-4 text-[#E8C97E]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#E8C97E]" />
                  )}
                </div>
              </button>

              {isSectionOpen && section.domains.map((dom) => {
                const domTitle = pickDomainTitle(sp.code, dom.titleAr, dom.titleFr);
                return (
                  <div
                    key={dom.id}
                    className="avoid-break overflow-hidden rounded-2xl border border-sage-200 bg-white shadow-xs"
                  >
                    <div className="border-b border-sage-100 bg-emerald-soft/60 px-5 py-3">
                      <h3 className="text-sm font-bold text-emerald-deep">
                        {domTitle}
                      </h3>
                      {!isPureEnglish && dom.descriptionAr && (
                        <p className="mt-0.5 text-[11px] text-slate-600">
                          {dom.descriptionAr}
                        </p>
                      )}
                    </div>

                    <div className="space-y-4 p-4">
                      {dom.subdomains.map((sub) => {
                        const subTitle = pickDomainTitle(
                          sp.code,
                          sub.titleAr,
                          sub.titleFr
                        );
                        return (
                          <div key={sub.id}>
                            <div className="mb-1.5 rounded-lg bg-sage-50 px-3 py-1.5">
                              <h4 className="text-xs font-bold text-sage-700">
                                {subTitle}
                              </h4>
                              {!isPureEnglish && sub.descriptionAr && (
                                <p className="text-[11px] text-slate-500">
                                  {sub.descriptionAr}
                                </p>
                              )}
                            </div>
                            <div className="overflow-x-auto">
                              <table
                                dir={loc.dir}
                                className={`w-full text-xs ${
                                  loc.dir === 'ltr' ? 'text-left' : 'text-right'
                                }`}
                              >
                                <thead>
                                  <tr className="border-b border-sage-200 text-sage-700">
                                    <th className="py-1.5 font-semibold">
                                      {loc.skillColHeader}
                                    </th>
                                    <th className="w-36 py-1.5 font-semibold sm:w-40">
                                      {loc.resultColHeader}
                                    </th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-sage-100">
                                  {sub.skills.map((sk) => {
                                    const meta = getLocalizedStatusMeta(
                                      sp.code,
                                      dom.scaleType,
                                      sk.status
                                    );
                                    const skTitle = pickSkillTitle(
                                      sp.code,
                                      sk.titleAr,
                                      sk.titleFr
                                    );
                                    return (
                                      <tr key={sk.id}>
                                        <td className="py-2 px-1">
                                          <div className="font-semibold text-slate-900">
                                            {skTitle}
                                          </div>
                                          {!isPureEnglish && sk.descriptionAr && (
                                            <div className="text-[11px] text-slate-500">
                                              {sk.descriptionAr}
                                            </div>
                                          )}
                                          {!isPureEnglish &&
                                            sk.status !== 'acquired' &&
                                            sk.supportTipAr && (
                                              <div className="mt-0.5 text-[11px] text-emerald-deep">
                                                <Lightbulb className="mx-1 inline h-3 w-3 text-sage-600" />
                                                {sk.supportTipAr}
                                              </div>
                                            )}
                                        </td>
                                        <td className="py-2 align-top">
                                          <span
                                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-bold ${meta.badgeClass}`}
                                          >
                                            <span
                                              className="h-2 w-2 shrink-0 rounded-full"
                                              style={{
                                                backgroundColor: meta.dotColor,
                                              }}
                                            />
                                            {meta.label}
                                          </span>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        );
                      })}

                      <div className="rounded-xl border border-sage-200 bg-sage-50/50 p-3 text-xs">
                        <div className="font-bold text-emerald-deep">
                          {loc.domainSummaryTitle}
                        </div>
                        <p className="mt-1 font-medium text-slate-800">
                          {loc.formatDomainSummaryCounts(
                            dom.summary.acquiredCount,
                            dom.summary.inProgressCount,
                            dom.summary.notAcquiredCount,
                            dom.summary.progressPercent
                          )}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {loc.formatCalculationNote(
                            dom.summary.evaluatedCount,
                            dom.scaleType === 'quran_3'
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>

      {/* قسم الملاحظات والتوصيات التربوية والفريق المساهم */}
      {data.contributors && data.contributors.length > 0 && (
        <section className="mt-6 overflow-hidden rounded-2xl border border-sage-200 bg-white shadow-xs">
          <div className="flex items-center gap-2 bg-emerald-brand px-5 py-3 text-sm font-bold text-white">
            <Users className="h-4 w-4" />
            <span>
              الملاحظات التربوية والفريق المساهم — Observations &amp; Équipe évaluatrice
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
            {data.contributors.map((c) => {
              const cLoc = getSpecialtyLocale(c.specialty);
              return (
                <div
                  key={`${c.teacherId}_${c.specialty}`}
                  dir={cLoc.dir}
                  className="rounded-xl border border-sage-200 bg-sage-50/40 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between border-b border-sage-200/70 pb-2">
                    <strong className="text-emerald-deep">{c.teacherName}</strong>
                    <span className="rounded-full bg-sage-100 px-2.5 py-0.5 font-bold text-sage-700">
                      {cLoc.sectionTitle}
                    </span>
                  </div>
                  {c.generalNotes && (
                    <p className="mt-1.5 text-slate-800">
                      <strong>{cLoc.generalNotesLabel}:</strong> {c.generalNotes}
                    </p>
                  )}
                  {c.difficulties && (
                    <p className="mt-1 text-slate-800">
                      <strong>{cLoc.difficultiesLabel}:</strong> {c.difficulties}
                    </p>
                  )}
                  {c.supportNeeded && (
                    <p className="mt-1 text-slate-800">
                      <strong>{cLoc.supportNeededLabel}:</strong> {c.supportNeeded}
                    </p>
                  )}
                  {c.recommendations && (
                    <p className="mt-1 text-emerald-deep">
                      <strong>{cLoc.recommendationsLabel}:</strong> {c.recommendations}
                    </p>
                  )}
                  {c.teacherSignatureDataUrl && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-sage-200/70 pt-2">
                      <span className="text-[10px] font-semibold text-slate-500">
                        التوقيع الإلكتروني:
                        {c.teacherSignedAt
                          ? ` ${new Date(c.teacherSignedAt).toLocaleDateString('ar-MA')}`
                          : ''}
                      </span>
                      <img
                        src={c.teacherSignatureDataUrl}
                        alt={`توقيع ${c.teacherName}`}
                        className="h-10 max-w-[120px] rounded border border-sage-200 bg-white p-0.5 object-contain"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* الخاتم الرسمي للإدارة يظهر فقط على الاستمارات المصادق عليها والمرسلة */}
          {data.sections.some((s) =>
            ['validated', 'sent_to_parent', 'viewed_by_parent'].includes(
              s.validationStatus || ''
            )
          ) && (
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-sage-200 bg-sage-50/40 px-5 py-4">
              <div>
                <div className="text-xs font-extrabold text-emerald-deep">
                  مصادقة وخاتم إدارة {data.institution.nameAr}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500" dir="ltr">
                  Validation officielle &amp; Cachet — {data.institution.nameFr}
                </div>
              </div>
              <OfficialInstitutionStamp institution={data.institution} size={96} />
            </div>
          )}
        </section>
      )}
      </div>
      )}

      {/* ========================== تبويب الأدعية والتفاعل ========================== */}
      {activeTab === 'duas_home' && (
      <div className="mt-5 space-y-5">
      {/* قسم أدعية الأطفال اليومية والقرآنية */}
      <div id="parent-duas-feedback" className="no-print scroll-mt-20">
        <ChildrenDuasSection compact />
      </div>

      {/* تفاعل ولي الأمر الاختياري حول الاستمارة */}
      <section className="no-print mt-6 rounded-2xl border border-sage-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-bold text-emerald-deep">
          انطباعكم حول استمارة تقييم مكتسبات طفلكم (اختياري)
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          يمكنكم مشاركة إدارة المؤسسة انطباعكم بضغطة زر واحدة، مع إمكانية إضافة ملاحظة اختيارية.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {REACTION_OPTIONS.map((opt) => {
            const active = reaction === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={savingFeedback}
                onClick={() => handleSaveFeedback(opt.value)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'border-emerald-brand bg-emerald-brand text-white shadow-xs'
                    : 'border-sage-200 bg-sage-50/50 text-slate-700 hover:bg-sage-100'
                }`}
              >
                <span className="text-base">{opt.emoji}</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={
              isFr
                ? 'Commentaire ou remarque optionnelle pour la direction...'
                : 'تعليق أو ملاحظة اختيارية لإدارة المؤسسة...'
            }
            className="h-10 flex-1 rounded-xl border border-sage-200 bg-ivory/60 px-3 text-xs focus:border-emerald-brand focus:bg-white focus:outline-none"
          />
          <div className="flex items-center gap-2">
            {comment !== (data.feedback?.comment || '') && (
              <Button
                size="sm"
                variant="outline"
                type="button"
                disabled={savingFeedback}
                onClick={() => setComment(data.feedback?.comment || '')}
              >
                {isFr ? 'Annuler' : 'إلغاء'}
              </Button>
            )}
            <Button
              size="sm"
              variant="primary"
              disabled={!reaction || savingFeedback}
              onClick={() => handleSaveFeedback()}
            >
              <Send className="h-3.5 w-3.5" />
              <span>{isFr ? 'Enregistrer' : 'حفظ التعليق'}</span>
            </Button>
          </div>
        </div>
      </section>
      </div>
      )}

      {/* شريط تنقّل سفلي ثابت للهاتف (تجربة تطبيق أصلي سلسة) */}
      <nav
        aria-label="التنقل السريع لولي الأمر"
        className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-[#E4D4B7] bg-white/95 px-2 py-1.5 backdrop-blur-md shadow-[0_-6px_20px_-8px_rgba(92,18,36,0.2)] sm:hidden"
      >
        <div className="grid grid-cols-5 gap-1">
          {navTabs.map((t) => {
            const Icon = t.icon;
            const isAct = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-extrabold transition ${
                  isAct ? 'bg-[#FDF2F4] text-[#7A1C32]' : 'text-slate-500'
                }`}
              >
                <Icon className={`h-4 w-4 ${isAct ? 'text-[#7A1C32]' : 'text-slate-400'}`} />
                <span className="truncate max-w-full px-0.5">
                  {isFr ? t.labelFr : t.labelAr}
                </span>
                {t.badge !== undefined && (
                  <span className="absolute top-0.5 right-1.5 rounded-full bg-[#7A1C32] px-1 text-[8.5px] font-black text-white">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </main>
  );
}
