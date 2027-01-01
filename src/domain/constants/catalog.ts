import type {
  AcademicYear,
  AppRole,
  AppSettings,
  AssessmentLevel,
  EducationLevel,
  EvaluationCategory,
  EvaluationItemKind,
  InvitationStatus,
  Period,
  QuranIndicator,
} from '../models/types';

export const ACADEMIC_YEAR = '2026-2027';

export const DEFAULT_ACADEMIC_YEARS: AcademicYear[] = [
  {
    id: '2026-2027',
    label: '2026-2027',
    startDate: '2026-09-07',
    endDate: '2027-06-25',
    isCurrent: true,
  },
];

export const INSTITUTION_INFO = {
  nameAr: 'مؤسسة السنابل للتربية والتعليم الأولي',
  subtitleAr: 'بطاقة تقييم مكتسبات الطفل وتتبع تطوره التربوي',
  nameFr: 'Institution Al-Sanabel – Éducation Préscolaire',
  subtitleFr: 'Suivi des acquis et évaluation des enfants',
  academicYear: ACADEMIC_YEAR,
} as const;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  institutionNameAr: INSTITUTION_INFO.nameAr,
  appNameAr: 'نظام تقييم مكتسبات الطفل',
  institutionNameFr: INSTITUTION_INFO.nameFr,
  logoUrl: undefined,
  showLogoInApp: true,
  showLogoInReports: true,

  primaryColor: '#0B6B53',
  secondaryColor: '#C89B3C',
  textColor: '#1C2B26',
  iconColor: '#3D6355',
  buttonColor: '#0B6B53',
  appBgColor: '#FAF8F3',
  cardBgColor: '#FFFFFF',
  menuBgColor: '#FFFFFF',

  arabicFont: 'Noto Sans Arabic',
  latinFont: 'Inter',
  fontScale: 'md',
  headingScale: 'normal',

  cardStyle: 'rounded',
  buttonStyle: 'rounded',
  iconStyle: 'regular',
  spacingDensity: 'comfortable',
  themeMode: 'light',

  updatedAt: '2026-12-27T00:00:00.000Z',
};

export interface AssessmentLevelMeta {
  id: AssessmentLevel;
  order: number;
  labelAr: string;
  shortLabelAr: string;
  labelFr: string;
  description: string;
  color: string;
  bgColor: string;
  borderColor: string;
}

/**
 * مستويات التقييم الأربعة الوحيدة المعتمدة في التطبيق والتقارير.
 */
export const ASSESSMENT_LEVELS: readonly AssessmentLevelMeta[] = [
  {
    id: 'acquired',
    order: 1,
    labelAr: 'اكتساب المهارة',
    shortLabelAr: 'مكتسبة',
    labelFr: 'Acquis',
    description: 'يتقن الطفل المهارة أو المقطع باستقلالية وبشكل متكرر.',
    color: '#0B6B53',
    bgColor: '#E6F4EE',
    borderColor: '#9ECDB8',
  },
  {
    id: 'in_progress',
    order: 2,
    labelAr: 'في طور الاكتساب',
    shortLabelAr: 'في طور الاكتساب',
    labelFr: 'En cours d’acquisition',
    description: 'يُظهر تقدماً ويحتاج إلى تدريب أو توجيه بسيط.',
    color: '#B47B14',
    bgColor: '#FDF5E3',
    borderColor: '#E9CF91',
  },
  {
    id: 'not_acquired',
    order: 3,
    labelAr: 'لم يكتسب المهارة بعد',
    shortLabelAr: 'لم تُكتسب بعد',
    labelFr: 'Non acquis',
    description: 'يحتاج إلى مرافقة تربوية وأنشطة دعم موجهة.',
    color: '#A84D3C',
    bgColor: '#FBEDEA',
    borderColor: '#E4B8AF',
  },
  {
    id: 'not_evaluated',
    order: 4,
    labelAr: 'لم يتم تقييمه بعد',
    shortLabelAr: 'لم يُقيّم بعد',
    labelFr: 'Non évalué',
    description: 'لم تُسجّل ملاحظة تقييم لهذا العنصر في هذه الفترة.',
    color: '#64748B',
    bgColor: '#F1F5F9',
    borderColor: '#CBD5E1',
  },
] as const;

export const ASSESSMENT_LEVEL_MAP: Record<AssessmentLevel, AssessmentLevelMeta> =
  ASSESSMENT_LEVELS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<AssessmentLevel, AssessmentLevelMeta>
  );

export interface EducationLevelMeta {
  id: EducationLevel;
  nameAr: string;
  nameFr: string;
  ageRangeAr: string;
  ageRangeFr: string;
}

export const EDUCATION_LEVELS: readonly EducationLevelMeta[] = [
  {
    id: 'PS',
    nameAr: 'رياض الأطفال',
    nameFr: 'Petite Section (PS)',
    ageRangeAr: 'من 3 إلى 4 سنوات',
    ageRangeFr: '3 à 4 ans',
  },
  {
    id: 'MS',
    nameAr: 'الأولى أولي',
    nameFr: 'Moyenne Section (MS)',
    ageRangeAr: 'من 4 إلى 5 سنوات',
    ageRangeFr: '4 à 5 ans',
  },
  {
    id: 'GS',
    nameAr: 'الثانية أولي',
    nameFr: 'Grande Section (GS)',
    ageRangeAr: 'من 5 إلى 6 سنوات',
    ageRangeFr: '5 à 6 ans',
  },
] as const;

export const EDUCATION_LEVEL_MAP: Record<EducationLevel, EducationLevelMeta> =
  EDUCATION_LEVELS.reduce(
    (acc, lvl) => {
      acc[lvl.id] = lvl;
      return acc;
    },
    {} as Record<EducationLevel, EducationLevelMeta>
  );

/**
 * مؤشرات التقييم التربوي للقرآن الكريم (قابلة للتعديل من الإدارة).
 */
export const DEFAULT_QURAN_INDICATORS: QuranIndicator[] = [
  {
    id: 'qi_pronunciation',
    titleAr: 'سلامة النطق',
    description: 'نطق الحروف والكلمات القرآنية بوضوح ومخارج مناسبة للسن.',
    order: 1,
    isActive: true,
  },
  {
    id: 'qi_recitation',
    titleAr: 'صحة التلاوة',
    description: 'موافقة التلاوة للرسم والنطق السليم مع مراعاة التوقف والتدرج.',
    order: 2,
    isActive: true,
  },
  {
    id: 'qi_recall',
    titleAr: 'التذكر والاسترجاع',
    description: 'استرجاع الآيات أو المقطع بعد التلقين دون تلقين مستمر.',
    order: 3,
    isActive: true,
  },
  {
    id: 'qi_completion',
    titleAr: 'القدرة على إتمام المقطع',
    description: 'إكمال السورة أو المقطع المبرمج بتسلسل متواصل.',
    order: 4,
    isActive: true,
  },
  {
    id: 'qi_age_fit',
    titleAr: 'مراعاة المهارات المناسبة للعمر',
    description: 'التفاعل والإنصات والأدب أثناء التلاوة بما يلائم عمر الطفل.',
    order: 5,
    isActive: true,
  },
];

/**
 * المجالات الستة للتعليم الأولي + المحاور المستقلة (الإنجليزية، القرآن الكريم، القيم والعبادات والسلوكات).
 */
export const EVALUATION_CATEGORIES: EvaluationCategory[] = [
  // أ. المجالات الستة للتعليم الأولي
  {
    code: 'dom_self_env',
    kind: 'domain',
    nameAr: 'استكشاف الذات والمحيط',
    nameFr: 'Explorer soi et son environnement',
    description: 'الانتباه، الفضول العلمي، استكشاف الذات والمحيط البيئي والتكنولوجي.',
    order: 1,
    isActive: true,
  },
  {
    code: 'dom_math_logic',
    kind: 'domain',
    nameAr: 'تنظيم التفكير والرياضيات الأولية',
    nameFr: 'Construire les outils de pensée',
    description: 'التصنيف، الترتيب، المقارنة، الأعداد والأشكال والتموقع في الفضاء.',
    order: 2,
    isActive: true,
  },
  {
    code: 'dom_lang_comm',
    kind: 'domain',
    nameAr: 'التعبير اللغوي والتواصل (عربية / فرنسية)',
    nameFr: 'Expression linguistique et communication',
    description: 'الاستماع، التعبير الشفوي، القراءة الأولية، الخط والكتابة.',
    order: 3,
    isActive: true,
  },
  {
    code: 'dom_motor_art',
    kind: 'domain',
    nameAr: 'التعبير الحركي والفني والجمالي',
    nameFr: 'Activité motrice et artistique',
    description: 'التناسق الحركي، التوازن، التخطيط الدقيق والتذوق الفني والجمالي.',
    order: 4,
    isActive: true,
  },
  {
    code: 'dom_social_emotional',
    kind: 'domain',
    nameAr: 'المجال الاجتماعي والانفعالي',
    nameFr: 'Développement social et affectif',
    description: 'التفاعل الإيجابي، الثقة بالنفس، التعبير عن المشاعر وضبط الانفعال.',
    order: 5,
    isActive: true,
  },
  {
    code: 'dom_autonomy_initiative',
    kind: 'domain',
    nameAr: 'الاستقلالية والريادة والمبادرة',
    nameFr: 'Autonomie et esprit d’initiative',
    description: 'الاعتماد على الذات، المبادرة، إتمام المهام وتحمل المسؤولية البسيطة.',
    order: 6,
    isActive: true,
  },

  // ب. المحاور المستقلة
  {
    code: 'english',
    kind: 'subject',
    nameAr: 'اللغة الإنجليزية',
    nameFr: 'Anglais',
    description: 'قابل للإضافة والتعديل والترتيب فور تزويدنا ببرنامج اللغة الإنجليزية.',
    order: 7,
    isActive: true,
    contentPendingFromAdmin: true,
  },
  {
    code: 'quran',
    kind: 'subject',
    nameAr: 'القرآن الكريم (الحزب الأخير)',
    nameFr: 'Saint Coran',
    description: 'منظّم إلى سور ومقاطع بمؤشرات تربوية (سلامة النطق، التلاوة، التذكر، الإتمام...).',
    order: 8,
    isActive: true,
    contentPendingFromAdmin: true,
  },
  {
    code: 'values_worship',
    kind: 'values',
    nameAr: 'القيم والعبادات والسلوكات',
    nameFr: 'Valeurs, pratiques et comportements',
    description: 'تقييم تربوي قائم على الملاحظة اليومية دون أحكام شخصية.',
    order: 9,
    isActive: true,
  },
];

export const EVALUATION_ITEM_KIND_LABELS: Record<EvaluationItemKind, string> = {
  skill: 'مهارة / كفاية',
  quran_surah: 'سورة قرآنية',
  quran_passage: 'مقطع / آيات',
  behavior_indicator: 'مؤشر سلوكي / قيمي',
};

export const APP_ROLE_META: Record<
  AppRole,
  { labelAr: string; labelFr: string; badgeClass: string }
> = {
  admin: {
    labelAr: 'الإدارة',
    labelFr: 'Admin',
    badgeClass: 'bg-emerald-soft text-emerald-deep border-emerald-muted',
  },
  teacher: {
    labelAr: 'مربية',
    labelFr: 'Éducatrice',
    badgeClass: 'bg-gold-soft text-gold-dark border-gold-light',
  },
  parent: {
    labelAr: 'ولي الأمر',
    labelFr: 'Parent',
    badgeClass: 'bg-sage-100 text-sage-600 border-sage-200',
  },
};

export const INVITATION_STATUS_META: Record<
  InvitationStatus,
  { labelAr: string; className: string }
> = {
  not_sent: {
    labelAr: 'لم يُوزّع بعد',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  pending_email_setup: {
    labelAr: 'بانتظار التفعيل',
    className: 'bg-gold-soft text-gold-dark border-gold-light',
  },
  invited: {
    labelAr: 'دعوة مرسلة',
    className: 'bg-emerald-soft text-emerald-deep border-emerald-muted',
  },
  verified: {
    labelAr: 'مفعّل',
    className: 'bg-lvl-acquired-bg text-lvl-acquired border-lvl-acquired-border',
  },
  disabled: {
    labelAr: 'موقوف',
    className: 'bg-lvl-not-acquired-bg text-lvl-not-acquired border-lvl-not-acquired-border',
  },
};

export const PERIODS: Period[] = [
  {
    id: 'period_1',
    nameAr: 'الدورة الأولى',
    nameFr: 'Premier semestre',
    academicYear: ACADEMIC_YEAR,
    startDate: '2026-09-07',
    endDate: '2027-01-22',
    durationNote: 'فترة التقييم الأولى للسنة الدراسية',
    isActive: false,
    order: 1,
  },
  {
    id: 'period_2',
    nameAr: 'الدورة الثانية',
    nameFr: 'Deuxième semestre',
    academicYear: ACADEMIC_YEAR,
    startDate: '2027-02-01',
    endDate: '2027-06-25',
    durationNote: 'فترة التقييم الثانية للسنة الدراسية',
    isActive: true,
    order: 2,
  },
];

export const ARABIC_FONT_OPTIONS: Array<{
  value: AppSettings['arabicFont'];
  label: string;
}> = [
  { value: 'Noto Sans Arabic', label: 'Noto Sans Arabic (الافتراضي — رسمي وواضح للطباعة و PDF)' },
  { value: 'Cairo', label: 'Cairo (عصري وواضح)' },
  { value: 'Tajawal', label: 'Tajawal (هادئ ومريح للقراءة)' },
  { value: 'Almarai', label: 'Almarai (تربوي أنيق)' },
  { value: 'IBM Plex Sans Arabic', label: 'IBM Plex Sans Arabic (متوازن)' },
];

export const LATIN_FONT_OPTIONS: Array<{
  value: AppSettings['latinFont'];
  label: string;
}> = [
  { value: 'Inter', label: 'Inter' },
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans' },
  { value: 'Segoe UI', label: 'Segoe UI' },
];
