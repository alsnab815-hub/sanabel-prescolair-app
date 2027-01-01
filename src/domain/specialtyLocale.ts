import type {
  EvaluationStatus,
  ScaleType,
  Specialty,
} from './officialTypes';

export interface LocalizedScaleOption {
  value: EvaluationStatus;
  label: string;
  activeClass: string;
  badgeClass: string;
  dotColor: string;
}

export interface SpecialtyLocale {
  dir: 'rtl' | 'ltr';
  lang: 'ar' | 'fr' | 'en';
  sectionTitle: string;
  formTitle: string;
  schoolYearLabel: string;
  childLabel: string;
  levelLabel: string;
  classLabel: string;
  teacherLabel: string;
  periodLabel: string;
  specialtyLabel: string;
  noAssignmentsMsg: string;
  noChildrenMsg: string;
  loadingWorkspaceMsg: string;
  loadingFormMsg: string;
  emptyDomainMsg: string;
  notesTitle: string;
  optionalBadge: string;
  generalNotesLabel: string;
  generalNotesPlaceholder: string;
  difficultiesLabel: string;
  difficultiesPlaceholder: string;
  supportNeededLabel: string;
  supportNeededPlaceholder: string;
  recommendationsLabel: string;
  recommendationsPlaceholder: string;
  shareWithParentLabel: string;
  saveButtonLabel: string;
  savingLabel: string;
  nextChildLabel: string;
  savedSuccessBanner: string;
  savedSuccessToast: string;
  saveErrorFallback: string;
  progressCounter: (evaluated: number, total: number) => string;
  savedAtLabel: (timeStr: string) => string;
  skillColHeader: string;
  resultColHeader: string;
  domainSummaryTitle: string;
  supportSkillsTitle: string;
  supportTipPrefix: string;
  formatDomainSummaryCounts: (acq: number, prog: number, notAcq: number, pct: number) => string;
  formatCalculationNote: (evaluated: number, isQuran: boolean) => string;
}

export function getSpecialtyLocale(specialty: Specialty | ''): SpecialtyLocale {
  if (specialty === 'Anglais') {
    return {
      dir: 'ltr',
      lang: 'en',
      sectionTitle: 'English Assessment',
      formTitle: 'Child Learning Assessment Form — English',
      schoolYearLabel: 'School Year',
      childLabel: "Child's Full Name *",
      levelLabel: 'School Level',
      classLabel: 'Class',
      teacherLabel: 'Teacher',
      periodLabel: 'School Period *',
      specialtyLabel: 'Assigned Subject',
      noAssignmentsMsg:
        'No classes have been assigned to your account yet. Please contact the school administration.',
      noChildrenMsg:
        'No children are currently registered in your assigned classes.',
      loadingWorkspaceMsg: 'Loading assessment form and assigned classes...',
      loadingFormMsg: 'Loading assessment sheet...',
      emptyDomainMsg: 'No skills have been added to this domain yet.',
      notesTitle: 'Pedagogical Observations (Optional)',
      optionalBadge: 'Optional',
      generalNotesLabel: 'General Notes',
      generalNotesPlaceholder: "General notes on the child's participation and progress...",
      difficultiesLabel: 'Observed Difficulties',
      difficultiesPlaceholder: 'Any observed difficulties...',
      supportNeededLabel: 'Areas Needing Support',
      supportNeededPlaceholder: 'Skills to reinforce...',
      recommendationsLabel: 'Pedagogical Recommendations',
      recommendationsPlaceholder: 'Practical tips and recommendations...',
      shareWithParentLabel: 'Display these observations on the parent assessment sheet',
      saveButtonLabel: 'Save Assessment',
      savingLabel: 'Saving...',
      nextChildLabel: 'Next Child',
      savedSuccessBanner: 'Assessment saved successfully to the database.',
      savedSuccessToast: 'Assessment saved successfully.',
      saveErrorFallback: 'Failed to save assessment. Please try again.',
      progressCounter: (e, t) => `Evaluated ${e} of ${t} skills`,
      savedAtLabel: (timeStr) => `Saved (${timeStr})`,
      skillColHeader: 'Skill',
      resultColHeader: 'Result',
      domainSummaryTitle: 'Domain Summary',
      supportSkillsTitle: 'Skills needing support:',
      supportTipPrefix: 'Support tip:',
      formatDomainSummaryCounts: (a, p, n, pct) =>
        `Acquired: ${a} • In progress: ${p} • Not acquired: ${n} • Progress: ${pct}%`,
      formatCalculationNote: (evaluated) =>
        `Progress is calculated only from evaluated skills (${evaluated} evaluated: Acquired = 100%, In progress = 50%).`,
    };
  }

  if (specialty === 'Français') {
    return {
      dir: 'ltr',
      lang: 'fr',
      sectionTitle: 'Langue Française',
      formTitle: "Fiche d'évaluation des acquis de l'enfant — Français",
      schoolYearLabel: 'Année scolaire',
      childLabel: "Nom et prénom de l'enfant *",
      levelLabel: 'Niveau scolaire',
      classLabel: 'Classe',
      teacherLabel: 'Éducatrice / Enseignant(e)',
      periodLabel: 'Période scolaire *',
      specialtyLabel: 'Spécialité assignée',
      noAssignmentsMsg:
        "Aucune classe n'est encore assignée à votre compte. Veuillez contacter l'administration.",
      noChildrenMsg:
        "Aucun enfant n'est actuellement inscrit dans vos classes assignées.",
      loadingWorkspaceMsg: "Chargement de la fiche d'évaluation...",
      loadingFormMsg: 'Chargement des domaines et compétences...',
      emptyDomainMsg:
        "Aucune compétence détaillée n'a encore été ajoutée par l'administration pour ce domaine.",
      notesTitle: 'Observations pédagogiques (facultatives)',
      optionalBadge: 'Facultatif',
      generalNotesLabel: 'Observations générales',
      generalNotesPlaceholder: "Observations générales sur l'évolution de l'enfant...",
      difficultiesLabel: 'Difficultés constatées',
      difficultiesPlaceholder: 'Difficultés observées le cas échéant...',
      supportNeededLabel: 'Points nécessitant un accompagnement',
      supportNeededPlaceholder: 'Compétences à renforcer...',
      recommendationsLabel: 'Recommandations pédagogiques',
      recommendationsPlaceholder: 'Conseils et recommandations pour la famille...',
      shareWithParentLabel: 'Afficher ces observations dans la fiche des parents',
      saveButtonLabel: "Enregistrer l'évaluation",
      savingLabel: 'Enregistrement...',
      nextChildLabel: 'Enfant suivant',
      savedSuccessBanner: "La fiche d'évaluation a été enregistrée avec succès.",
      savedSuccessToast: 'Évaluation enregistrée avec succès.',
      saveErrorFallback: "Échec de l'enregistrement. Veuillez réessayer.",
      progressCounter: (e, t) => `${e} compétence(s) évaluée(s) sur ${t}`,
      savedAtLabel: (timeStr) => `Enregistré (${timeStr})`,
      skillColHeader: 'Compétence',
      resultColHeader: 'Résultat',
      domainSummaryTitle: 'Synthèse du domaine',
      supportSkillsTitle: 'Compétences nécessitant un accompagnement :',
      supportTipPrefix: 'Conseil :',
      formatDomainSummaryCounts: (a, p, n, pct) =>
        `Acquis : ${a} • En cours d'acquisition : ${p} • Non acquis : ${n} • Progression : ${pct}%`,
      formatCalculationNote: (evaluated) =>
        `Progression calculée uniquement sur les compétences évaluées (${evaluated} évaluée(s) : Acquis = 100%, En cours = 50%).`,
    };
  }

  // Arabe & Coran (العربية)
  const isCoran = specialty === 'Coran';
  return {
    dir: 'rtl',
    lang: 'ar',
    sectionTitle: isCoran ? 'القرآن الكريم والأدعية' : 'اللغة العربية',
    formTitle: isCoran
      ? 'استمارة تقييم مكتسبات الطفل — القرآن الكريم والأدعية'
      : 'استمارة تقييم مكتسبات الطفل — اللغة العربية',
    schoolYearLabel: 'السنة الدراسية',
    childLabel: 'الاسم الكامل للطفل *',
    levelLabel: 'المستوى الدراسي',
    classLabel: 'القسم',
    teacherLabel: 'المربية / الأستاذ(ة)',
    periodLabel: 'الفترة الدراسية *',
    specialtyLabel: 'مادة التقويم المسندة',
    noAssignmentsMsg:
      'لم يتم إسناد أي قسم لحسابك بعد. يرجى التواصل مع إدارة المؤسسة لإسناد الأقسام الخاصة بك.',
    noChildrenMsg: 'لا يوجد أطفال مسجلون حالياً في الأقسام المسندة إليك.',
    loadingWorkspaceMsg: 'جاري تحميل استمارة تقييم مكتسبات الطفل...',
    loadingFormMsg: 'جاري تحميل محاور ومهارات الاستمارة...',
    emptyDomainMsg: 'لم تُضَف مهارات تفصيلية لهذا المحور بعد من طرف الإدارة.',
    notesTitle: 'الملاحظات والتوصيات التربوية (اختيارية)',
    optionalBadge: 'اختيارية',
    generalNotesLabel: 'ملاحظات عامة',
    generalNotesPlaceholder: 'ملاحظات عامة حول تفاعل الطفل وتطوره...',
    difficultiesLabel: 'الصعوبات المسجلة',
    difficultiesPlaceholder: 'الصعوبات الملاحظة إن وجدت...',
    supportNeededLabel: 'الجوانب التي تحتاج إلى دعم',
    supportNeededPlaceholder: 'المهارات التي يستحسن تعزيزها...',
    recommendationsLabel: 'التوصيات التربوية',
    recommendationsPlaceholder: 'توجيهات ونصائح تربوية للأسرة...',
    shareWithParentLabel: 'عرض هذه الملاحظات والتوصيات في استمارة ولي الأمر',
    saveButtonLabel: 'حفظ التقييم',
    savingLabel: 'جاري الحفظ...',
    nextChildLabel: 'الطفل التالي',
    savedSuccessBanner: 'تم حفظ استمارة تقييم مكتسبات الطفل بنجاح في قاعدة البيانات.',
    savedSuccessToast: 'تم حفظ التقييم بنجاح.',
    saveErrorFallback: 'فشل حفظ التقييم. يرجى المحاولة مرة أخرى.',
    progressCounter: (e, t) => `تم تقييم ${e} من أصل ${t} عنصراً`,
    savedAtLabel: (timeStr) => `محفوظ (${timeStr})`,
    skillColHeader: isCoran ? 'السورة / الدعاء' : 'المهارة المحددة وتفسيرها',
    resultColHeader: 'نتيجة الطفل',
    domainSummaryTitle: 'ملخص المحور',
    supportSkillsTitle: 'المهارات التي تحتاج إلى دعم:',
    supportTipPrefix: 'توصية دعم:',
    formatDomainSummaryCounts: (a, p, n, pct) =>
      isCoran
        ? `حفظها وأتقنها: ${a} • في طور الحفظ: ${p} • لم يحفظها: ${n} • نسبة التقدم: ${pct}%`
        : `مكتسب: ${a} • في طور الاكتساب: ${p} • غير مكتسب: ${n} • نسبة التقدم: ${pct}%`,
    formatCalculationNote: (evaluated, quran) =>
      quran
        ? `احتُسبت نسبة التقدم على أساس السور المقوَّمة فقط (${evaluated} سورة): «حفظها وأتقنها» = 100%، و«في طور الحفظ» = 50%، دون احتساب غير المقوَّمة.`
        : `احتُسبت نسبة التقدم على أساس المهارات المقوَّمة فقط (${evaluated} مهارة): «مكتسب» = 100%، و«في طور الاكتساب» = 50%، دون احتساب المهارات التي لم يتم تقييمها بعد.`,
  };
}

/**
 * خيارات التقييم بلغة التخصص المطابقة تماماً:
 * - العربية: مكتسب / في طور الاكتساب / غير مكتسب
 * - الفرنسية: Acquis / En cours d'acquisition / Non acquis
 * - الإنجليزية: Acquired / In progress / Not acquired
 * - القرآن الكريم: حفظها وأتقنها / في طور الحفظ / لم يحفظها
 */
export function getLocalizedScaleOptions(
  specialty: Specialty | '',
  scaleType: ScaleType
): LocalizedScaleOption[] {
  if (scaleType === 'quran_3') {
    return [
      {
        value: 'acquired',
        label: 'حفظها وأتقنها',
        activeClass: 'bg-[#15803d] text-white border-[#15803d] shadow-xs',
        badgeClass: 'bg-[#dcfce7] text-[#15803d] border-[#86efac]',
        dotColor: '#15803d',
      },
      {
        value: 'in_progress',
        label: 'في طور الحفظ',
        activeClass: 'bg-[#ea580c] text-white border-[#ea580c] shadow-xs',
        badgeClass: 'bg-[#ffedd5] text-[#c2410c] border-[#fdba74]',
        dotColor: '#ea580c',
      },
      {
        value: 'not_acquired',
        label: 'لم يحفظها',
        activeClass: 'bg-[#dc2626] text-white border-[#dc2626] shadow-xs',
        badgeClass: 'bg-[#fee2e2] text-[#b91c1c] border-[#fca5a5]',
        dotColor: '#dc2626',
      },
    ];
  }

  const labels =
    specialty === 'Anglais'
      ? { acquired: 'Acquired', in_progress: 'In progress', not_acquired: 'Not acquired' }
      : specialty === 'Français'
        ? {
            acquired: 'Acquis',
            in_progress: "En cours d'acquisition",
            not_acquired: 'Non acquis',
          }
        : {
            acquired: 'مكتسب',
            in_progress: 'في طور الاكتساب',
            not_acquired: 'غير مكتسب',
          };

  const all: LocalizedScaleOption[] = [
    {
      value: 'acquired',
      label: labels.acquired,
      activeClass: 'bg-[#15803d] text-white border-[#15803d] shadow-xs',
      badgeClass: 'bg-[#dcfce7] text-[#15803d] border-[#86efac]',
      dotColor: '#15803d',
    },
    {
      value: 'in_progress',
      label: labels.in_progress,
      activeClass: 'bg-[#ea580c] text-white border-[#ea580c] shadow-xs',
      badgeClass: 'bg-[#ffedd5] text-[#c2410c] border-[#fdba74]',
      dotColor: '#ea580c',
    },
    {
      value: 'not_acquired',
      label: labels.not_acquired,
      activeClass: 'bg-[#dc2626] text-white border-[#dc2626] shadow-xs',
      badgeClass: 'bg-[#fee2e2] text-[#b91c1c] border-[#fca5a5]',
      dotColor: '#dc2626',
    },
  ];

  if (scaleType === 'domain_4') {
    const notEvalLabel =
      specialty === 'Anglais'
        ? 'Not evaluated'
        : specialty === 'Français'
          ? 'Non évalué'
          : 'لم يتم تقييمه بعد';
    return [
      all[0], // Acquis
      all[2], // Non acquis
      all[1], // En cours d'acquisition
      {
        value: 'not_evaluated',
        label: notEvalLabel,
        activeClass: 'bg-[#475569] text-white border-[#475569] shadow-xs',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
        dotColor: '#64748b',
      },
    ];
  }

  return scaleType === 'value_2' ? all.filter((o) => o.value !== 'in_progress') : all;
}

export function getLocalizedStatusMeta(
  specialty: Specialty | '',
  scaleType: ScaleType,
  status: EvaluationStatus
): LocalizedScaleOption {
  const opts = getLocalizedScaleOptions(specialty, scaleType);
  return opts.find((o) => o.value === status) ?? opts[0];
}

export function pickDomainTitle(
  specialty: Specialty | '',
  titleAr: string,
  titleFr: string
): string {
  if (specialty === 'Français' || specialty === 'Anglais') {
    return titleFr || titleAr;
  }
  return titleAr || titleFr;
}

export function pickSkillTitle(
  specialty: Specialty | '',
  titleAr: string,
  titleFr: string
): string {
  if (specialty === 'Français' || specialty === 'Anglais') {
    return titleFr || titleAr;
  }
  return titleAr || titleFr;
}
