-- =============================================================================
-- مؤسسة السنابل للتربية والتعليم الأولي — Institution Al-Sanabel
-- Migration: 202701010006_arabic_progressive_skills_4_levels.sql
-- ترحيل إضافي آمن (غير مدمر) لتحديث مهارات مجال اللغة العربية حسب المستوى الدراسي
-- (PS: 15 مهارة • MS: 16 مهارة • GS: 17 مهارة) مع الاحتفاظ بالمجالات الثمانية الكبرى
-- (dom_ar_1..dom_ar_8) وتفعيل مستويات التقييم الأربعة (مكتسب، غير مكتسب، في طور الاكتساب،
-- لم يتم تقييمه بعد) وأرشفة المهارات القديمة دون حذف أي تقييم سابق.
-- =============================================================================

BEGIN;

-- 1. تفعيل مستويات التقييم الأربعة (domain_4) على المجالات الثمانية للغة العربية دون تغيير عناوينها
UPDATE public.assessment_domains
SET scale_type = 'domain_4'
WHERE id IN (
  'dom_ar_1', 'dom_ar_2', 'dom_ar_3', 'dom_ar_4',
  'dom_ar_5', 'dom_ar_6', 'dom_ar_7', 'dom_ar_8'
);

-- 2. أرشفة المهارات والمجالات الفرعية القديمة في اللغة العربية فقط (دون حذف أي سجل أو تقييم سابق)
UPDATE public.skills
SET is_active = FALSE, is_archived = TRUE
WHERE domain_id IN (
  'dom_ar_1', 'dom_ar_2', 'dom_ar_3', 'dom_ar_4',
  'dom_ar_5', 'dom_ar_6', 'dom_ar_7', 'dom_ar_8'
)
AND id NOT LIKE 'sk_ar_v4_%';

UPDATE public.assessment_subdomains
SET is_active = FALSE, is_archived = TRUE
WHERE domain_id IN (
  'dom_ar_1', 'dom_ar_2', 'dom_ar_3', 'dom_ar_4',
  'dom_ar_5', 'dom_ar_6', 'dom_ar_7', 'dom_ar_8'
)
AND id NOT LIKE 'sub_ar_v4_%';

-- 3. إنشاء المجالات الفرعية المبسّطة (مجال فرعي واحد واضح لكل مجال كبير)
INSERT INTO public.assessment_subdomains (id, domain_id, title_ar, title_fr, description_ar, sort_order, is_active, is_archived)
VALUES
  ('sub_ar_v4_1', 'dom_ar_1', 'الاستقلالية وقواعد القسم', 'Autonomie et règles de classe', '', 1, TRUE, FALSE),
  ('sub_ar_v4_2', 'dom_ar_2', 'الذات والبيئة والزمن', 'Connaissance de soi, environnement et temps', '', 1, TRUE, FALSE),
  ('sub_ar_v4_3', 'dom_ar_3', 'الأعداد والأشكال والمنطق', 'Nombres, formes et logique', '', 1, TRUE, FALSE),
  ('sub_ar_v4_4', 'dom_ar_4', 'التواصل الشفهي والحروف والاستعداد للقراءة والكتابة', 'Expression orale, lettres et préparation lecture/écriture', '', 1, TRUE, FALSE),
  ('sub_ar_v4_5', 'dom_ar_5', 'التآزر الحسي الحركي', 'Coordination sensorimotrice', '', 1, TRUE, FALSE),
  ('sub_ar_v4_6', 'dom_ar_6', 'التعبير الفني والأنشطة الإبداعية', 'Expression artistique et créativité', '', 1, TRUE, FALSE),
  ('sub_ar_v4_7', 'dom_ar_7', 'القيم والتعاون والاحترام', 'Valeurs, coopération et respect', '', 1, TRUE, FALSE),
  ('sub_ar_v4_8', 'dom_ar_8', 'تنظيم العمل والتركيز', 'Organisation et concentration', '', 1, TRUE, FALSE)
ON CONFLICT (id) DO UPDATE SET
  title_ar = EXCLUDED.title_ar,
  title_fr = EXCLUDED.title_fr,
  is_active = TRUE,
  is_archived = FALSE;

-- 4. إدراج المهارات المختصرة والمتدرجة حسب PS (15) وMS (16) وGS (17)
INSERT INTO public.skills (
  id, domain_id, subdomain_id, level_id, levels_json,
  title_ar, title_fr, description_ar, support_tip_ar, sort_order, is_active, is_archived
)
VALUES
  -- المجال 1: السلوك المدرسي والاستقلالية
  ('sk_ar_v4_1_ps_1', 'dom_ar_1', 'sub_ar_v4_1', NULL, '["PS"]'::jsonb, 'يتأقلم مع القسم ويتبع التعليمات البسيطة اليومية', '', '', '', 1, TRUE, FALSE),
  ('sk_ar_v4_1_ps_2', 'dom_ar_1', 'sub_ar_v4_1', NULL, '["PS"]'::jsonb, 'يعتني بأغراضه الشخصية ويرتب أدواته بمساعدة بسيطة', '', '', '', 2, TRUE, FALSE),
  ('sk_ar_v4_1_ms_1', 'dom_ar_1', 'sub_ar_v4_1', NULL, '["MS"]'::jsonb, 'ينجز الأنشطة اليومية ويرتب أدواته باستقلالية مناسبة', '', '', '', 3, TRUE, FALSE),
  ('sk_ar_v4_1_ms_2', 'dom_ar_1', 'sub_ar_v4_1', NULL, '["MS"]'::jsonb, 'يحترم قواعد القسم وينتظر دوره أثناء الأنشطة', '', '', '', 4, TRUE, FALSE),
  ('sk_ar_v4_1_gs_1', 'dom_ar_1', 'sub_ar_v4_1', NULL, '["GS"]'::jsonb, 'يتحمل مسؤولية أدواته ويلتزم بقواعد القسم باستقلالية تامة', '', '', '', 5, TRUE, FALSE),
  ('sk_ar_v4_1_gs_2', 'dom_ar_1', 'sub_ar_v4_1', NULL, '["GS"]'::jsonb, 'يحافظ على التركيز ويكمل مهامه الدراسية حتى النهاية', '', '', '', 6, TRUE, FALSE),

  -- المجال 2: استكشاف الذات والمحيط
  ('sk_ar_v4_2_ps_1', 'dom_ar_2', 'sub_ar_v4_2', NULL, '["PS"]'::jsonb, 'يتعرف على اسمه وأعضاء جسمه الأساسية وأفراد أسرته', '', '', '', 1, TRUE, FALSE),
  ('sk_ar_v4_2_ps_2', 'dom_ar_2', 'sub_ar_v4_2', NULL, '["PS"]'::jsonb, 'يميّز بعض العناصر المألوفة في محيطه (حيوانات، فواكه، أشياء القسم)', '', '', '', 2, TRUE, FALSE),
  ('sk_ar_v4_2_ms_1', 'dom_ar_2', 'sub_ar_v4_2', NULL, '["MS"]'::jsonb, 'يصف محيطه القريب ويميّز الفصول والأيام والألوان الأساسية', '', '', '', 3, TRUE, FALSE),
  ('sk_ar_v4_2_ms_2', 'dom_ar_2', 'sub_ar_v4_2', NULL, '["MS"]'::jsonb, 'يلتزم بقواعد النظافة والسلامة الأساسية داخل القسم', '', '', '', 4, TRUE, FALSE),
  ('sk_ar_v4_2_gs_1', 'dom_ar_2', 'sub_ar_v4_2', NULL, '["GS"]'::jsonb, 'يحدد المعالم الزمنية (أيام الأسبوع، الفصول، أمس/اليوم/غداً) والمكانية', '', '', '', 5, TRUE, FALSE),
  ('sk_ar_v4_2_gs_2', 'dom_ar_2', 'sub_ar_v4_2', NULL, '["GS"]'::jsonb, 'يعبّر عن معلومات بسيطة حول الطبيعة والبيئة والوقاية الصحية', '', '', '', 6, TRUE, FALSE),

  -- المجال 3: بناء أدوات التفكير الرياضي والمنطق
  ('sk_ar_v4_3_ps_1', 'dom_ar_3', 'sub_ar_v4_3', NULL, '["PS"]'::jsonb, 'يميّز الأشكال الأساسية (دائرة، مربع) والأحجام (كبير/صغير)', '', '', '', 1, TRUE, FALSE),
  ('sk_ar_v4_3_ps_2', 'dom_ar_3', 'sub_ar_v4_3', NULL, '["PS"]'::jsonb, 'يعدّ شفهياً الأعداد البسيطة (من 1 إلى 5) في مواقف ملموسة', '', '', '', 2, TRUE, FALSE),
  ('sk_ar_v4_3_ms_1', 'dom_ar_3', 'sub_ar_v4_3', NULL, '["MS"]'::jsonb, 'يتعرف على الأعداد المدروسة (حتى 10) ويربط العدد بالكمية المناسبة', '', '', '', 3, TRUE, FALSE),
  ('sk_ar_v4_3_ms_2', 'dom_ar_3', 'sub_ar_v4_3', NULL, '["MS"]'::jsonb, 'يصنّف ويرتّب الأشياء حسب اللون أو الشكل أو الحجم', '', '', '', 4, TRUE, FALSE),
  ('sk_ar_v4_3_gs_1', 'dom_ar_3', 'sub_ar_v4_3', NULL, '["GS"]'::jsonb, 'يعدّ ويكتب الأعداد المدروسة ويقارن بين الكميات (أكبر، أصغر، يساوي)', '', '', '', 5, TRUE, FALSE),
  ('sk_ar_v4_3_gs_2', 'dom_ar_3', 'sub_ar_v4_3', NULL, '["GS"]'::jsonb, 'يحل وضعيات منطقية بسيطة ويكمل متتاليات ويجري عمليات جمع بسيطة', '', '', '', 6, TRUE, FALSE),

  -- المجال 4: أدوات التعبير اللغوي والتواصل (متدرج بوضوح حسب PS / MS / GS)
  ('sk_ar_v4_4_ps_1', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["PS"]'::jsonb, 'يستمع بانتباه إلى القصص القصيرة ويفهم التعليمات البسيطة', '', '', '', 1, TRUE, FALSE),
  ('sk_ar_v4_4_ps_2', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["PS"]'::jsonb, 'يعبّر شفهياً بكلمات وجمل بسيطة عن حاجاته ومشاهداته', '', '', '', 2, TRUE, FALSE),
  ('sk_ar_v4_4_ps_3', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["PS"]'::jsonb, 'يشارك في الأناشيد والمحفوظات القصيرة باللغة العربية', '', '', '', 3, TRUE, FALSE),
  ('sk_ar_v4_4_ps_4', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["PS"]'::jsonb, 'يحترم دور الآخرين أثناء الحديث والإنصات داخل القسم', '', '', '', 4, TRUE, FALSE),
  ('sk_ar_v4_4_ps_5', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["PS"]'::jsonb, 'يتعرف أولياً على بعض الحروف والكلمات المألوفة المدروسة في القسم', '', '', '', 5, TRUE, FALSE),

  ('sk_ar_v4_4_ms_1', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["MS"]'::jsonb, 'يستمع إلى القصص ويجيب عن أسئلة فهم بسيطة حول أحداثها', '', '', '', 6, TRUE, FALSE),
  ('sk_ar_v4_4_ms_2', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["MS"]'::jsonb, 'يشارك في الحوار والتعبير الشفهي بجمل واضحة ويوظّف مفردات جديدة', '', '', '', 7, TRUE, FALSE),
  ('sk_ar_v4_4_ms_3', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["MS"]'::jsonb, 'يشارك في الأناشيد والمحفوظات ويحترم آداب الحديث والإنصات', '', '', '', 8, TRUE, FALSE),
  ('sk_ar_v4_4_ms_4', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["MS"]'::jsonb, 'يتعرف على الحروف العربية المدروسة ويميّز بينها شكلاً وصوتاً', '', '', '', 9, TRUE, FALSE),
  ('sk_ar_v4_4_ms_5', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["MS"]'::jsonb, 'يميّز المقاطع الصوتية البسيطة ويربط الكلمات المألوفة بالصور', '', '', '', 10, TRUE, FALSE),
  ('sk_ar_v4_4_ms_6', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["MS"]'::jsonb, 'يُظهر استعداداً أولياً للكتابة (مسك القلم، التخطيط، رسم حروف بسيطة مدروسة)', '', '', '', 11, TRUE, FALSE),

  ('sk_ar_v4_4_gs_1', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["GS"]'::jsonb, 'يفهم القصص المسموعة ويعيد سرد أحداثها بترتيب سليم', '', '', '', 12, TRUE, FALSE),
  ('sk_ar_v4_4_gs_2', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["GS"]'::jsonb, 'يشارك في الحوار ويعبّر شفهياً بطلاقة وتوظيف سليم للمفردات العربية', '', '', '', 13, TRUE, FALSE),
  ('sk_ar_v4_4_gs_3', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["GS"]'::jsonb, 'يشارك في الأناشيد والمحفوظات ويحترم دور الآخرين أثناء الحديث والإنصات', '', '', '', 14, TRUE, FALSE),
  ('sk_ar_v4_4_gs_4', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["GS"]'::jsonb, 'يتعرف على الحروف العربية المدروسة ويميّز بينها في مختلف مواقعها', '', '', '', 15, TRUE, FALSE),
  ('sk_ar_v4_4_gs_5', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["GS"]'::jsonb, 'يربط الحروف بأصواتها وحركاتها القصيرة ويكوّن مقاطع صوتية', '', '', '', 16, TRUE, FALSE),
  ('sk_ar_v4_4_gs_6', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["GS"]'::jsonb, 'يقرأ مقاطع وكلمات عربية بسيطة حسب البرنامج المعتمد', '', '', '', 17, TRUE, FALSE),
  ('sk_ar_v4_4_gs_7', 'dom_ar_4', 'sub_ar_v4_4', NULL, '["GS"]'::jsonb, 'يكتب الحروف المدروسة وكلمات بسيطة (ومنها اسمه) بخط واضح على السطر', '', '', '', 18, TRUE, FALSE),

  -- المجال 5: تنمية السلوك الحسي الحركي
  ('sk_ar_v4_5_ps_1', 'dom_ar_5', 'sub_ar_v4_5', NULL, '["PS"]'::jsonb, 'يتحكم في حركاته الأساسية ويمسك القلم والأدوات البسيطة بمساعدة', '', '', '', 1, TRUE, FALSE),
  ('sk_ar_v4_5_ms_1', 'dom_ar_5', 'sub_ar_v4_5', NULL, '["MS"]'::jsonb, 'يضبط مسك القلم والتخطيط والتلوين داخل الحدود المناسبة', '', '', '', 2, TRUE, FALSE),
  ('sk_ar_v4_5_gs_1', 'dom_ar_5', 'sub_ar_v4_5', NULL, '["GS"]'::jsonb, 'يتحكم بدقة في الحركات الدقيقة والتآزر البصري الحركي للكتابة والقص', '', '', '', 3, TRUE, FALSE),

  -- المجال 6: تنمية الذوق الفني والجمالي
  ('sk_ar_v4_6_ps_1', 'dom_ar_6', 'sub_ar_v4_6', NULL, '["PS"]'::jsonb, 'يشارك بحماس في أنشطة التلوين والرسم والأنشطة الإيقاعية البسيطة', '', '', '', 1, TRUE, FALSE),
  ('sk_ar_v4_6_ms_1', 'dom_ar_6', 'sub_ar_v4_6', NULL, '["MS"]'::jsonb, 'ينجز أعمالاً فنية وتشكيلية بسيطة باختيار مناسب للألوان', '', '', '', 2, TRUE, FALSE),
  ('sk_ar_v4_6_gs_1', 'dom_ar_6', 'sub_ar_v4_6', NULL, '["GS"]'::jsonb, 'يبدع في الرسم والتشكيل والأناشيد مع عناية بالتفاصيل والذوق الجمالي', '', '', '', 3, TRUE, FALSE),

  -- المجال 7: القيم وقواعد العيش المشترك
  ('sk_ar_v4_7_ps_1', 'dom_ar_7', 'sub_ar_v4_7', NULL, '["PS"]'::jsonb, 'يستعمل عبارات التحية والأدب البسيطة ويشارك أقرانه اللعب', '', '', '', 1, TRUE, FALSE),
  ('sk_ar_v4_7_ms_1', 'dom_ar_7', 'sub_ar_v4_7', NULL, '["MS"]'::jsonb, 'يحترم المربية وزملاءه ويتعاون معهم في الأنشطة الجماعية', '', '', '', 2, TRUE, FALSE),
  ('sk_ar_v4_7_gs_1', 'dom_ar_7', 'sub_ar_v4_7', NULL, '["GS"]'::jsonb, 'يلتزم بقيم الاحترام والصدق والتعاون ويحل الخلافات البسيطة بهدوء', '', '', '', 3, TRUE, FALSE),

  -- المجال 8: التخطيط والتنظيم والوظائف التنفيذية
  ('sk_ar_v4_8_ps_1', 'dom_ar_8', 'sub_ar_v4_8', NULL, '["PS"]'::jsonb, 'ينفّذ تعليمة بسيطة من خطوة واحدة في النشاط', '', '', '', 1, TRUE, FALSE),
  ('sk_ar_v4_8_ms_1', 'dom_ar_8', 'sub_ar_v4_8', NULL, '["MS"]'::jsonb, 'يتبع تعليمات متسلسلة من خطوتين وينظم أدوات عمله', '', '', '', 2, TRUE, FALSE),
  ('sk_ar_v4_8_gs_1', 'dom_ar_8', 'sub_ar_v4_8', NULL, '["GS"]'::jsonb, 'يخطط لإنجاز مهمته بخطوات مرتبة ويراجع عمله قبل تسليمه', '', '', '', 3, TRUE, FALSE)
ON CONFLICT (id) DO UPDATE SET
  levels_json = EXCLUDED.levels_json,
  title_ar = EXCLUDED.title_ar,
  is_active = TRUE,
  is_archived = FALSE;

COMMIT;
