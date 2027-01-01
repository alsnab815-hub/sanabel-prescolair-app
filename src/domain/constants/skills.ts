import type { EvaluationItem } from '../models/types';

/**
 * مؤشرات تربوية واضحة وقابلة للملاحظة دون عشوائية أو تكرار:
 * - المجالات الستة للتعليم الأولي (تشمل الكتابة والخط والقراءة والتواصل والرياضيات والحركي والاجتماعي والاستقلالية)
 * - محور القيم والعبادات والسلوكات داخل المؤسسة (الملاحظة اليومية دون أحكام شخصية)
 *
 * ملاحظة مهمة:
 * - لا يُوضع برنامج نهائي للغة الإنجليزية أو لسور الحزب الأخير قبل تزويد الإدارة بالتفاصيل الدقيقة.
 */
export function buildInitialEvaluationItems(): EvaluationItem[] {
  const now = '2026-09-01T09:00:00.000Z';
  const make = (
    id: string,
    categoryCode: string,
    kind: EvaluationItem['kind'],
    order: number,
    titleAr: string,
    titleFr: string | undefined,
    description: string,
    levels: EvaluationItem['levels']
  ): EvaluationItem => ({
    id,
    categoryCode,
    kind,
    titleAr,
    titleFr,
    description,
    levels,
    order,
    isActive: true,
    createdAt: now,
  });

  return [
    // 1. استكشاف الذات والمحيط
    make('sk_env_1', 'dom_self_env', 'skill', 1, 'الانتباه والتركيز أثناء الأنشطة والملاحظة', 'Attention et observation', 'يتابع النشاط أو العرض المبسّط لفترة مناسبة لعمره.', ['PS', 'MS', 'GS']),
    make('sk_env_2', 'dom_self_env', 'skill', 2, 'التعرف على أعضاء الجسم والحواس ومحيطه القريب', 'Corps et environnement proche', 'يسمّي أجزاء جسمه الأساسية ويميز عناصر محيطه اليومي.', ['PS', 'MS', 'GS']),
    make('sk_env_3', 'dom_self_env', 'skill', 3, 'فهم التعليمات البسيطة والمتتابعة وتنفيذها', 'Compréhension des consignes', 'ينفذ تعليمة من خطوة أو خطوتين بوضوح.', ['MS', 'GS']),

    // 2. تنظيم التفكير والرياضيات الأولية
    make('sk_mth_1', 'dom_math_logic', 'skill', 1, 'التصنيف والمطابقة حسب الشكل أو اللون أو الحجم', 'Classification et tri', 'يفرز العناصر المتشابهة وفق معيار محدد.', ['PS', 'MS', 'GS']),
    make('sk_mth_2', 'dom_math_logic', 'skill', 2, 'العدّ الشفوي وربط الرقم بالكمية المناسبة', 'Dénombrement et chiffres', 'يعدّ بتسلسل صحيح ويطابق الكمية بالرقم المناسب لمستواه.', ['PS', 'MS', 'GS']),
    make('sk_mth_3', 'dom_math_logic', 'skill', 3, 'المقارنة والتموقع في الفضاء والترتيب المنطقي', 'Comparaison et repérage spatial', 'يميز أكثر/أقل، أطول/أقصر، فوق/تحت، ويرتب تسلسلاً بسيطاً.', ['MS', 'GS']),

    // 3. التعبير اللغوي والتواصل (عربية / فرنسية)
    make('sk_lng_1', 'dom_lang_comm', 'skill', 1, 'الإنصات وفهم القصص والحوارات المبسطة بالعربية', 'Compréhension orale (AR)', 'يجيب عن أسئلة بسيطة حول قصة أو موقف يومي.', ['PS', 'MS', 'GS']),
    make('sk_lng_2', 'dom_lang_comm', 'skill', 2, 'التعبير الشفوي بجمل واضحة ومفيدة بالعربية', 'Expression orale (AR)', 'يعبّر عن حاجته أو يصف صورة بجمل عربية مفهومة.', ['PS', 'MS', 'GS']),
    make('sk_lng_3', 'dom_lang_comm', 'skill', 3, 'التمييز البصري والسمعي للحروف وقراءة المقاطع البسيطة', 'Lecture et conscience phonologique', 'يميز أصوات الحروف ويقرأ مقاطع أو كلمات مألوفة.', ['MS', 'GS']),
    make('sk_lng_4', 'dom_lang_comm', 'skill', 4, 'الخط والكتابة ومسك القلم بطريقة سليمة', 'Graphisme et écriture', 'يتحكم في القلم ورسم الخطوط ويكتب الحروف أو اسمه بوضوح.', ['PS', 'MS', 'GS']),
    make('sk_lng_5', 'dom_lang_comm', 'skill', 5, 'التواصل الشفوي المبسط باللغة الفرنسية', 'Communication orale (FR)', 'يستوعب التحيات والمفردات اليومية ويردد عبارات قصيرة بالفرنسية.', ['PS', 'MS', 'GS']),

    // 4. التعبير الحركي والفني والجمالي
    make('sk_mot_1', 'dom_motor_art', 'skill', 1, 'التوازن والتآزر الحركي العام أثناء الأنشطة', 'Motricité globale', 'يتحرك بتوازن ويشارك بارتياح في الألعاب الحركية.', ['PS', 'MS', 'GS']),
    make('sk_mot_2', 'dom_motor_art', 'skill', 2, 'التآزر الدقيق لليد والعين (التلوين، القص، التشكيل)', 'Motricité fine', 'يتحكم في الأدوات البسيطة بدقة متناسبة مع عمره.', ['PS', 'MS', 'GS']),
    make('sk_mot_3', 'dom_motor_art', 'skill', 3, 'التعبير الفني والالتزام بالألوان والأشكال', 'Expression artistique', 'يوظف الألوان والأشكال لإنجاز أعمال إبداعية منظمة.', ['PS', 'MS', 'GS']),

    // 5. المجال الاجتماعي والانفعالي
    make('sk_soc_1', 'dom_social_emotional', 'skill', 1, 'التفاعل الإيجابي والتعاون والمشاركة مع الأقران', 'Coopération et partage', 'يشارك الألعاب ويعمل بهدوء ضمن مجموعة صغيرة.', ['PS', 'MS', 'GS']),
    make('sk_soc_2', 'dom_social_emotional', 'skill', 2, 'التعبير عن المشاعر بالكلمات وضبط الانفعال', 'Expression et régulation émotionnelle', 'يعبر عن مشاعره بلطف ويهدأ بتوجيه تربوي مناسب.', ['PS', 'MS', 'GS']),
    make('sk_soc_3', 'dom_social_emotional', 'skill', 3, 'الثقة بالنفس أثناء المشاركة والتحدث أمام المجموعة', 'Confiance en soi', 'يبادر للمشاركة ويعرض عمله بارتياح.', ['PS', 'MS', 'GS']),

    // 6. الاستقلالية والريادة والمبادرة
    make('sk_aut_1', 'dom_autonomy_initiative', 'skill', 1, 'الاستقلالية في تدبير حاجاته اليومية وترتيب أدواته', 'Autonomie quotidienne', 'يعتمد على نفسه في المهام اليومية البسيطة المناسبة لسنه.', ['PS', 'MS', 'GS']),
    make('sk_aut_2', 'dom_autonomy_initiative', 'skill', 2, 'المبادرة لتجربة أنشطة جديدة وإتمام المهمة', 'Prise d’initiative et persévérance', 'يحاول ذاتياً ويتابع نشاطه حتى إنجازه.', ['PS', 'MS', 'GS']),
    make('sk_aut_3', 'dom_autonomy_initiative', 'skill', 3, 'اقتراح حلول بسيطة وتحمل مسؤولية صغيرة في القسم', 'Responsabilité et créativité', 'يقبل مهاماً بسيطة ويقترح بدائل أثناء اللعب الهادف.', ['MS', 'GS']),

    // محور القيم والعبادات والسلوكات داخل المؤسسة (ملاحظة تربوية يومية)
    make('val_1', 'values_worship', 'behavior_indicator', 1, 'احترام الآخرين (المربية والزملاء)', undefined, 'يتعامل بلطف ولباقة مع جميع أفراد المؤسسة.', ['PS', 'MS', 'GS']),
    make('val_2', 'values_worship', 'behavior_indicator', 2, 'التعاون والمشاركة وانتظار الدور', undefined, 'يشارك زملاءه ويحترم دوره أثناء اللعب والحوار.', ['PS', 'MS', 'GS']),
    make('val_3', 'values_worship', 'behavior_indicator', 3, 'النظام واحترام قواعد القسم', undefined, 'يلتزم بالتعليمات التنظيمية اليومية داخل القسم.', ['PS', 'MS', 'GS']),
    make('val_4', 'values_worship', 'behavior_indicator', 4, 'النظافة والعناية بالذات والمكان', undefined, 'يحافظ على نظافته الشخصية وترتيب محيطه.', ['PS', 'MS', 'GS']),
    make('val_5', 'values_worship', 'behavior_indicator', 5, 'الاستئذان وآداب التعامل اليومي', undefined, 'يستعمل عبارات الاستئذان والتحية والشكر والاعتذار.', ['PS', 'MS', 'GS']),
    make('val_6', 'values_worship', 'behavior_indicator', 6, 'السلوكات الإيجابية والصدق والأمانة البسيطة', undefined, 'يُظهر سلوكات بنّاءة ومتزنة في المواقف اليومية.', ['PS', 'MS', 'GS']),
    make('val_7', 'values_worship', 'behavior_indicator', 7, 'الممارسات والعبادات المناسبة لعمر الطفل', undefined, 'يردد الأدعية اليومية ويشارك في الآداب الإسلامية المبسطة.', ['PS', 'MS', 'GS']),
    make('val_8', 'values_worship', 'behavior_indicator', 8, 'التطور في تحمل المسؤولية والاستقلالية', undefined, 'يبادر لأداء مهامه البسيطة ويتحمل مسؤوليتها تدريجياً.', ['PS', 'MS', 'GS']),
  ];
}
