import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Save,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../../data/apiClient';
import { useAuth } from '../../application/AuthContext';
import type {
  InstitutionSettingsDto,
  LessonPlanDto,
  Specialty,
} from '../../domain/officialTypes';
import { downloadLessonPlanPdfDirect } from '../reports/officialPdfBuilder';
import { Button, Card, CardHeader } from '../../components/ui/Primitives';

const MOROCCAN_THEMES = [
  'المشروع 1: المدرسة والأصدقاء — L’école et les amis',
  'المشروع 2: الجسم والتغذية والنظافة — Le corps, l’alimentation et l’hygiène',
  'المشروع 3: الأسرة والبيت — La famille et la maison',
  'المشروع 4: الطبيعة والحيوانات والفصول — La nature, les animaux et les saisons',
  'المشروع 5: الحي والقرية والمدينة والوطن — Le quartier, la ville et la patrie',
  'المشروع 6: المهن ووسائل النقل والتواصل — Les métiers et les transports',
];

const MOROCCAN_DOMAINS = [
  'استكشاف الذات والمحيط — Découverte de soi et de son environnement',
  'تنظيم التفكير (الرياضيات والمنطق) — Construction des outils de pensée',
  'التعبير اللغوي والتواصل — Expression linguistique et communication',
  'السلوك الحسي الحركي — Développement sensorimoteur',
  'الذوق الفني والجمالي — Goût artistique et esthétique',
  'القيم وقواعد العيش المشترك — Valeurs et règles du vivre-ensemble',
];

const STATUS_BADGE: Record<
  LessonPlanDto['status'],
  { label: string; cls: string }
> = {
  draft: { label: 'مسودة', cls: 'border-slate-200 bg-slate-50 text-slate-700' },
  submitted: { label: 'مرسلة إلى المدير', cls: 'border-[#E8C97E] bg-[#FBF4E4] text-[#8F641B]' },
  reviewed: { label: 'تمت مراجعتها', cls: 'border-[#5B21B6]/30 bg-[#F3E8FF] text-[#5B21B6]' },
  approved: { label: 'مصادق عليها ✓', cls: 'border-[#6EE7B7] bg-[#ECFDF5] text-[#047857]' },
};

export function EducatorLessonPlansPanel({
  assignedClasses,
  teacherSpecialties,
  institution,
}: {
  assignedClasses: Array<{ classId: string; classCode: string; levelCode: string }>;
  teacherSpecialties: Specialty[];
  institution: InstitutionSettingsDto;
}) {
  const { notify, user } = useAuth();
  const [plans, setPlans] = useState<LessonPlanDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // حقول الجذاذة التربوية وفق الإطار المنهاجي للتعليم الأولي بالمغرب
  const [editingId, setEditingId] = useState<string | null>(null);
  const [classId, setClassId] = useState(assignedClasses[0]?.classId || '');
  const [levelCode, setLevelCode] = useState(assignedClasses[0]?.levelCode || 'GS');
  const [specialty, setSpecialty] = useState<Specialty>(teacherSpecialties[0] || 'Arabe');
  const [projectTheme, setProjectTheme] = useState(MOROCCAN_THEMES[0]);
  const [subTheme, setSubTheme] = useState('');
  const [learningDomain, setLearningDomain] = useState(MOROCCAN_DOMAINS[2]);
  const [activityTitle, setActivityTitle] = useState('');
  const [weekLabel, setWeekLabel] = useState('الأسبوع 1');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [objectives, setObjectives] = useState('');
  const [didacticTools, setDidacticTools] = useState('');
  const [phaseObservation, setPhaseObservation] = useState('');
  const [phasePractice, setPhasePractice] = useState('');
  const [phaseApplication, setPhaseApplication] = useState('');
  const [evaluationNotes, setEvaluationNotes] = useState('');

  const loadPlans = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{ lessonPlans: LessonPlanDto[] }>(
        '/api/teacher/lesson-plans'
      );
      setPlans(res.lessonPlans || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر تحميل الجذاذات.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const resetForm = () => {
    setEditingId(null);
    setActivityTitle('');
    setSubTheme('');
    setObjectives('');
    setDidacticTools('');
    setPhaseObservation('');
    setPhasePractice('');
    setPhaseApplication('');
    setEvaluationNotes('');
  };

  const handleAutoGenerate = () => {
    const isFr = specialty === 'Français';
    const title =
      activityTitle.trim() ||
      (isFr ? 'Découverte et expression autour du thème' : 'نشاط استكشافي وتواصلي حول المشروع');
    if (!activityTitle.trim()) setActivityTitle(title);

    if (isFr) {
      setObjectives(
        `- Permettre à l’enfant (${levelCode}) de découvrir et nommer les éléments liés à « ${title} ».\n- Développer l’écoute active, l’autonomie et la participation en groupe dans le domaine : ${learningDomain}.`
      );
      setDidacticTools(
        'Images illustrées, flashcards, objets concrets, ardoises, comptine thématique, feuilles d’application.'
      );
      setPhaseObservation(
        `• Accueil rituel et mise en situation par une comptine ou une image déclencheuse autour de « ${title} ».\n• Questions ouvertes pour susciter la curiosité et recueillir les représentations spontanées des enfants.`
      );
      setPhasePractice(
        `• Manipulation guidée en petit groupe avec le matériel didactique.\n• Répétition ludique, jeux de tri/nomination et échanges oraux accompagnés par l’éducatrice.`
      );
      setPhaseApplication(
        `• Activité individuelle adaptée au niveau ${levelCode} (coloriage dirigé, association ou jeu de réinvestissement).\n• Verbalisation finale par les enfants et valorisation des réussites.`
      );
      setEvaluationNotes(
        'Observation directe de la participation, de la compréhension de la consigne et de l’aisance orale/motrice.'
      );
    } else {
      setObjectives(
        `- أن يتعرّف الطفل (مستوى ${levelCode}) على مفردات ومفاهيم مرتبطة بنشاط «${title}».\n- أن يشارك بتفاعل وإيجابية ضمن المجموعة في مجال: ${learningDomain}.`
      );
      setDidacticTools(
        'بطاقات مصورة، مجسمات ملموسة، نشيد تربوي، ألواح، أوراق نشاط تطبيقية، وأقلام ملونة.'
      );
      setPhaseObservation(
        `• تهيئة نفسية وتربوية عبر نشيد قصير أو حكاية مصورة مرتبطة بـ «${title}».\n• طرح أسئلة بسيطة ومفتوحة لتحفيز الملاحظة والاكتشاف التلقائي لدى الأطفال.`
      );
      setPhasePractice(
        `• ممارسة موجهة في مجموعات صغيرة باستعمال الوسائل الديداكتيكية الملموسة.\n• ألعاب تربوية للتكرار والتمييز وبناء المكتسبات بتوجيه وتشجيع المربية.`
      );
      setPhaseApplication(
        `• إنجاز نشاط تطبيقي فردي مناسب لمستوى ${levelCode} (تلوين موجه، ربط، أو توظيف شفهي).\n• استثمار جماعي وتثمين مجهودات الأطفال بعبارات تشجيعية.`
      );
      setEvaluationNotes(
        'ملاحظة مباشرة لمدى استيعاب الطفل للتعليمة ومشاركته الفعالة مع تقديم دعم فوري للمتعثرين.'
      );
    }
    notify('تم توليد الجذاذة التربوية وفق الإطار المنهاجي المغربي — يمكنك تعديلها بحرية قبل الحفظ أو الإرسال.');
  };

  const handleSave = async (submitToAdmin: boolean) => {
    if (!activityTitle.trim()) {
      notify('يرجى كتابة عنوان النشاط أولاً (أو الضغط على التوليد التلقائي).', 'warning');
      return;
    }
    try {
      setSaving(true);
      await apiRequest('/api/teacher/lesson-plans', {
        method: 'POST',
        body: JSON.stringify({
          id: editingId,
          classId: classId || null,
          levelCode,
          specialty,
          projectTheme,
          subTheme,
          learningDomain,
          activityTitle,
          weekLabel,
          durationMinutes,
          objectives,
          didacticTools,
          phaseObservation,
          phasePractice,
          phaseApplication,
          evaluationNotes,
          submitToAdmin,
        }),
      });
      notify(
        submitToAdmin
          ? 'تم إرسال الجذاذة التربوية إلى المدير بنجاح مع إصدار إشعار فوري.'
          : 'تم حفظ الجذاذة التربوية كمسودة بنجاح.'
      );
      resetForm();
      await loadPlans();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حفظ الجذاذة.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEditPlan = (p: LessonPlanDto) => {
    setEditingId(p.id);
    setClassId(p.classId || '');
    setLevelCode(p.levelCode);
    setSpecialty(p.specialty);
    setProjectTheme(p.projectTheme);
    setSubTheme(p.subTheme);
    setLearningDomain(p.learningDomain);
    setActivityTitle(p.activityTitle);
    setWeekLabel(p.weekLabel);
    setDurationMinutes(p.durationMinutes);
    setObjectives(p.objectives);
    setDidacticTools(p.didacticTools);
    setPhaseObservation(p.phaseObservation);
    setPhasePractice(p.phasePractice);
    setPhaseApplication(p.phaseApplication);
    setEvaluationNotes(p.evaluationNotes);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeletePlan = async (p: LessonPlanDto) => {
    if (!window.confirm(`هل تريد حذف الجذاذة «${p.activityTitle}»؟`)) return;
    try {
      await apiRequest(`/api/teacher/lesson-plans/${p.id}`, { method: 'DELETE' });
      notify('تم حذف الجذاذة بنجاح.');
      await loadPlans();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر حذف الجذاذة.', 'error');
    }
  };

  const handleDownloadPdf = async (p: LessonPlanDto) => {
    try {
      setDownloadingId(p.id);
      await downloadLessonPlanPdfDirect(institution, p);
      notify('تم تنزيل الجذاذة بصيغة PDF A4 بنجاح.');
    } catch {
      notify('تعذّر تنزيل الجذاذة PDF.', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="توليد وإعداد جذاذة تربوية — وفق الإطار المنهاجي للتعليم الأولي بالمغرب"
          subtitle="المشروع الموضوعاتي • المجالات التعلمية الستة • المراحل الثلاث (ملاحظة واستكشاف ← ممارسة وبناء ← تطبيق وتوظيف)"
          action={
            <Button size="sm" variant="gold" onClick={handleAutoGenerate}>
              <Sparkles className="h-3.5 w-3.5" />
              <span>توليد جذاذة جاهزة تلقائياً</span>
            </Button>
          }
        />

        <div className="space-y-4 p-5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block font-bold text-emerald-deep">القسم والمستوى</label>
              <select
                value={classId}
                onChange={(e) => {
                  const id = e.target.value;
                  setClassId(id);
                  const found = assignedClasses.find((c) => c.classId === id);
                  if (found) setLevelCode(found.levelCode);
                }}
                className="h-10 w-full rounded-xl border border-sage-200 bg-white px-3 font-bold text-emerald-deep"
              >
                {assignedClasses.map((c) => (
                  <option key={c.classId} value={c.classId}>
                    {c.classCode} — {c.levelCode}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-bold text-emerald-deep">التخصص</label>
              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value as Specialty)}
                className="h-10 w-full rounded-xl border border-sage-200 bg-white px-3 font-bold text-emerald-deep"
              >
                {teacherSpecialties.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-bold text-emerald-deep">الأسبوع / اليوم</label>
              <input
                type="text"
                value={weekLabel}
                onChange={(e) => setWeekLabel(e.target.value)}
                placeholder="مثال: الأسبوع 2 — اليوم 3"
                className="h-10 w-full rounded-xl border border-sage-200 bg-ivory/40 px-3"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-emerald-deep">المدة الزمنية (بالدقائق)</label>
              <input
                type="number"
                min={5}
                max={120}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 30)}
                className="h-10 w-full rounded-xl border border-sage-200 bg-ivory/40 px-3"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-emerald-deep">المشروع الموضوعاتي</label>
              <select
                value={projectTheme}
                onChange={(e) => setProjectTheme(e.target.value)}
                className="h-10 w-full rounded-xl border border-sage-200 bg-white px-3 font-semibold text-emerald-deep"
              >
                {MOROCCAN_THEMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-bold text-emerald-deep">المجال التعلمي</label>
              <select
                value={learningDomain}
                onChange={(e) => setLearningDomain(e.target.value)}
                className="h-10 w-full rounded-xl border border-sage-200 bg-white px-3 font-semibold text-emerald-deep"
              >
                {MOROCCAN_DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-bold text-emerald-deep">عنوان النشاط *</label>
              <input
                type="text"
                value={activityTitle}
                onChange={(e) => setActivityTitle(e.target.value)}
                placeholder="مثال: التعرف على حرف الباء / تصنيف الأشكال الهندسية..."
                className="h-10 w-full rounded-xl border border-sage-200 bg-ivory/40 px-3 font-semibold"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-emerald-deep">المكوّن الفرعي (اختياري)</label>
              <input
                type="text"
                value={subTheme}
                onChange={(e) => setSubTheme(e.target.value)}
                placeholder="مثال: مرافق المدرسة / الفواكه والخضر..."
                className="h-10 w-full rounded-xl border border-sage-200 bg-ivory/40 px-3"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-emerald-deep">الأهداف التعلمية</label>
              <textarea
                rows={3}
                value={objectives}
                onChange={(e) => setObjectives(e.target.value)}
                className="w-full rounded-xl border border-sage-200 bg-ivory/40 p-2.5 leading-relaxed"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-emerald-deep">الوسائل الديداكتيكية</label>
              <textarea
                rows={3}
                value={didacticTools}
                onChange={(e) => setDidacticTools(e.target.value)}
                className="w-full rounded-xl border border-sage-200 bg-ivory/40 p-2.5 leading-relaxed"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block font-extrabold text-[#5C1224]">
                1. مرحلة الملاحظة والاستكشاف
              </label>
              <textarea
                rows={4}
                value={phaseObservation}
                onChange={(e) => setPhaseObservation(e.target.value)}
                className="w-full rounded-xl border border-sage-200 bg-ivory/40 p-2.5 leading-relaxed"
              />
            </div>
            <div>
              <label className="mb-1 block font-extrabold text-[#5B21B6]">
                2. مرحلة الممارسة والبناء
              </label>
              <textarea
                rows={4}
                value={phasePractice}
                onChange={(e) => setPhasePractice(e.target.value)}
                className="w-full rounded-xl border border-sage-200 bg-ivory/40 p-2.5 leading-relaxed"
              />
            </div>
            <div>
              <label className="mb-1 block font-extrabold text-[#047857]">
                3. مرحلة التطبيق والتوظيف
              </label>
              <textarea
                rows={4}
                value={phaseApplication}
                onChange={(e) => setPhaseApplication(e.target.value)}
                className="w-full rounded-xl border border-sage-200 bg-ivory/40 p-2.5 leading-relaxed"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold text-emerald-deep">التقويم والدعم وملاحظات المربية</label>
            <textarea
              rows={2}
              value={evaluationNotes}
              onChange={(e) => setEvaluationNotes(e.target.value)}
              className="w-full rounded-xl border border-sage-200 bg-ivory/40 p-2.5 leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-sage-100 pt-3">
            {editingId && (
              <Button size="sm" variant="outline" onClick={resetForm} disabled={saving}>
                إلغاء
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={saving || downloadingId === 'draft_preview' || !activityTitle.trim()}
              onClick={() => {
                const selectedClass = assignedClasses.find((c) => c.classId === classId);
                void handleDownloadPdf({
                  id: 'draft_preview',
                  teacherId: '',
                  teacherName: user?.fullName || 'المربية',
                  classId: classId || null,
                  classCode: selectedClass?.classCode || null,
                  levelCode,
                  specialty,
                  projectTheme,
                  subTheme,
                  learningDomain,
                  activityTitle: activityTitle.trim(),
                  weekLabel,
                  durationMinutes,
                  objectives,
                  didacticTools,
                  phaseObservation,
                  phasePractice,
                  phaseApplication,
                  evaluationNotes,
                  status: 'draft',
                  adminFeedback: '',
                  submittedAt: null,
                  reviewedAt: null,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                });
              }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {downloadingId === 'draft_preview' ? 'جارٍ التجهيز...' : 'تنزيل الجذاذة PDF'}
              </span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() => void handleSave(false)}
            >
              <Save className="h-3.5 w-3.5" />
              <span>حفظ كمسودة</span>
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={saving}
              onClick={() => void handleSave(true)}
            >
              <Send className="h-3.5 w-3.5" />
              <span>إرسال الجذاذة إلى المدير</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* لائحة جذاذات المربية المحفوظة والمرسلة */}
      <Card>
        <CardHeader
          title={`جذاذاتي التربوية (${plans.length})`}
          subtitle="يمكنك طباعة أي جذاذة بصيغة PDF A4 أو تعديلها أو متابعة مصادقة المدير عليها"
        />
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">جاري تحميل الجذاذات...</div>
        ) : plans.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            <BookOpen className="mx-auto mb-2 h-6 w-6 text-slate-400" />
            لم تُنشئ أي جذاذة بعد. استعمل زر «توليد جذاذة جاهزة تلقائياً» أعلاه للبدء السريع.
          </div>
        ) : (
          <div className="divide-y divide-sage-100">
            {plans.map((p) => {
              const badge = STATUS_BADGE[p.status] || STATUS_BADGE.draft;
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <FileText className="h-4 w-4 text-[#7A1C32]" />
                      <strong className="text-sm text-[#5C1224]">{p.activityTitle}</strong>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-600">
                      {p.levelCode} {p.classCode ? `(${p.classCode})` : ''} • {p.specialty} •{' '}
                      {p.learningDomain}
                    </div>
                    {p.adminFeedback && (
                      <div className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-[#6EE7B7] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#065F46]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>توجيه المدير: {p.adminFeedback}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={downloadingId === p.id}
                      onClick={() => void handleDownloadPdf(p)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{downloadingId === p.id ? 'جارٍ التنزيل...' : 'تنزيل PDF'}</span>
                    </Button>
                    {p.status !== 'approved' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => handleEditPlan(p)}>
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600 hover:bg-red-50"
                          onClick={() => void handleDeletePlan(p)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
