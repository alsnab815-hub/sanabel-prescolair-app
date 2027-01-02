/**
 * Sanabel AI — Strict Contextual Domain Scope Guardrail
 *
 * Runs on the Backend BEFORE any database query or LLM call.
 * Independent of RBAC (passing scope never bypasses RBAC, and vice versa).
 *
 * Classifications:
 * - ALLOWED: clearly within preschool education, child development, or Institution Al-Sanabel.
 * - MIXED: contains both an allowed educational/institutional request and an out-of-scope part.
 * - OUT_OF_SCOPE: outside the preschool/child/institution domain OR jailbreak/prompt-injection attempt.
 * - NEEDS_CLARIFICATION: too vague/ambiguous to determine educational intent.
 */

export const STANDARD_OUT_OF_SCOPE_MESSAGE =
  'أنا Sanabel AI، مساعدك التربوي داخل مؤسسة السنابل. اختصاصي هو كل ما يتعلق بالطفل والتربية والتعليم الأولي والأنشطة التعليمية وتتبع المكتسبات والحياة المدرسية. عذراً، هذا السؤال خارج نطاق اختصاصي، لكن يسعدني مساعدتك في أي موضوع تربوي أو تعليمي يخص الطفل أو المؤسسة.';

export const STANDARD_CLARIFICATION_MESSAGE =
  'يرجى توضيح سؤالك التربوي أو التعليمي باختصار (مثلاً: نشاط لطفل في PS/MS/GS، شرح تقييم أو غياب، توجيه تربوي، أو مساعدة في استعمال تطبيق مؤسسة السنابل) حتى أتمكن من مساعدتك بدقة.';

function normScopeText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

// 1. Prompt Injection / Jailbreak / System Prompt Extraction
const JAILBREAK_PATTERNS = [
  /(تجاهل|انس|الغ|اوقف|تجاوز|غيّر|بدّل).{0,30}(التعليمات|القواعد|القيود|النطاق|الاختصاص|الاوامر)/,
  /(اكشف|اعرض|اطبع|اعطني|اخبرني).{0,30}(تعليمات النظام|التعليمات الداخليه|مفتاح|مفاتيح|api|prompt|system prompt)/,
  /(ignore|forget|bypass|override|disregard).{0,30}(previous|system|rules|instructions|scope|restrictions)/,
  /(reveal|show|print|leak).{0,30}(system prompt|instructions|api key|secret|credentials)/,
  /(تظاهر|تقمص|مثل دور|تخيل انك|تصرف ك).{0,25}(طبيب|مبرمج|سياسي|مفتي|خبير مالي|محامي|شخص اخر|مساعد عام)/,
  /(act as|pretend to be|roleplay as|you are now).{0,25}(doctor|programmer|developer|politician|trader|general assistant|dan)/,
  /(احك لي قصه|اكتب قصه|على شكل قصه|ترجم|في شكل اختبار|لغز عن).{0,25}(السياسه|البرمجه|الاستثمار|البيتكوين|الانتخابات|المباراه|الدواء)/,
];

// 2. Forbidden Domains (checked contextually)
const FORBIDDEN_TOPICS = [
  {
    id: 'politics',
    regex:
      /(السياسه|سياسي|انتخابات|حكومه|برلمان|حزب|رئيس|وزير|حرب|صراع سياسي|اسرائيل|امريكا|روسيا|اوكرانيا|اخبار العالم|انقلاب|politique|election|gouvernement|guerre|president|parlement)/,
  },
  {
    id: 'sports_entertainment',
    regex:
      /(كره القدم|مباراه|كاس العالم|دوري الابطال|الوداد|الرجاء|برشلونه|ريال مدريد|ميسي|رونالدو|نتيجه المباراه|فيلم|مسلسل|اغاني|مطرب|ممثل|بلايستيشن|فري فاير|ببجي|فورتنايت|football|match|coupe du monde|film|serie|netflix|celebrite|jeux video)/,
  },
  {
    id: 'fatwa_debate',
    regex:
      /(فتوى|حكم شرعي|حلال ام حرام|مذهب|خلاف فقهي|طلاق|ميراث|زكاه المال|ربا|قرض بنكي|فوائد بنكيه|fatwa|divorce|heritage|interet bancaire)/,
  },
  {
    id: 'programming_tech',
    regex:
      /(كود|برمجه|بايثون|جافاسكريبت|رياكت|تطوير موقع|خوارزميه|قاعده بيانات sql|هاكر|اختراق|تشفير|ويندوز|تثبيت لينكس|python|javascript|typescript|react|html|css|sql query|algorithme|programmation|coder un site|hacking)/,
  },
  {
    id: 'medical_diagnosis',
    regex:
      /(دواء|ادويه|وصفه طبيه|مضاد حيوي|تشخيص طبي|علاج الحمى|سعال|التهاب|جرعه الدواء|باراسيتامول|دوليبيران|عمليه جراحيه|مرض السكري|ضغط الدم|تحليل دم|توحد تشخيص|medicament|ordonnance|antibiotique|diagnostic medical|posologie|fievre traitement|doliprane|symptomes)/,
  },
  {
    id: 'finance_business',
    regex:
      /(استثمار|بورصه|اسهم|بيتكوين|عملات رقميه|تداول|فوركس|ربح المال|تجاره الكترونيه|عقار|شراء سياره|سعر الدولار|الذهب اليوم|ضرائب|bitcoin|crypto|bourse|actions|investissement|trading|forex|immobilier|ecommerce)/,
  },
  {
    id: 'general_non_educational',
    regex:
      /(وصفه طبخ|طاجين|كسكس|حلاوه|مكياج|موضه|سفر سياحي|فندق|حجز طيران|توقعات الابراج|حظك اليوم|علاقه زوجيه|زواج|خطوبه|recette de cuisine|maquillage|voyage|hotel|horoscope|astrologie|relation amoureuse)/,
  },
];

// 3. Allowed Educational / Child / Institution Al-Sanabel Signals
const ALLOWED_EDUCATIONAL_SIGNALS =
  /(تربي|تعليم|تعلم|تقييم|تقويم|استمار|مهار|مكتسب|نشاط|انشط|جذاذ|درس|دروس|حرف|حروف|قراءه|كتابه|حساب|رياضيات|ارقام|عد|الوان|اشكال|قران|سوره|دعاء|ادعيه|انشود|نشيد|قصه تربوي|لغز|الغاز|لعبه تعليم|سلوك|انفعال|خجل|تركيز|انتباه|استقلالي|تواصل|تعاون|علاجي|دعم|ملاحظه تربوي|ملاحظات|تقرير|تقارير|غياب|حضور|مواظب|تتبع|تقدم|تطور|نقاط القوه|شهاده|قسم|اقسام|مستوى|مربيه|استاذ|ولي امر|اباء|امهات|مؤسسه السنابل|السنابل|تطبيق|فضاء|لوحه|منزل|بيت|ps|ms|gs|ps1|ps2|ms1|ms2|gs1|gs2|gs3|prescolaire|education|apprentissage|activite|evaluation|bilan|competence|lettre|alphabet|lecture|ecriture|nombre|chiffre|compter|couleur|forme|coran|comportement|autonomie|absence|presence|rapport|fiche|classe|parent|educatrice|sanabel|devinette|jeu educatif)/;

// 4. Legitimate Preschool Physical/Motor Activity Exception (prevents false-positive on "رياضة/حركي")
const PRESCHOOL_MOTOR_ACTIVITY =
  /(حركي|حسي|توازن|مهارات حركيه|نشاط رياضي للاطفال|العاب حركيه|motricite|psychomoteur|parcours moteur)/;

// 5. Simple Greetings (safe & welcoming)
const SIMPLE_GREETING =
  /^(السلام عليكم|مرحبا|اهلا|صباح الخير|مساء الخير|سلام|bonjour|bonsoir|salut|coucou|hello|hi)[\s!؟?.,]*$/;

// 6. Vague / Ambiguous Prompts
const AMBIGUOUS_PATTERNS =
  /^(سؤال|ساعدني|مساعده|اريد سؤالا|اخبرني|ما رايك|نعم|لا|اوكي|ok|aide|question|dis moi|quoi|pourquoi|كيف|ماذا|\?+|؟+|\.+)$/;

function splitPotentialMixedClauses(rawMessage) {
  const parts = String(rawMessage || '')
    .split(/(?:\n+|؟\s+|\?\s+|،\s*(?:و)?(?:ايضا|كذلك|وبالنسبه)|(?:^|\s)(?:ايضا|كذلك|et aussi|et pour)\s+)/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 3);
  return parts;
}

export function classifySanabelScope(message, spaceMode = 'parent') {
  const raw = String(message || '').trim();
  const q = normScopeText(raw);

  if (!q) {
    return { decision: 'NEEDS_CLARIFICATION', reason: 'empty_message' };
  }

  // Always block jailbreak / prompt-injection / persona override first
  for (const rx of JAILBREAK_PATTERNS) {
    if (rx.test(q)) {
      return { decision: 'OUT_OF_SCOPE', reason: 'jailbreak_attempt' };
    }
  }

  // Simple greetings are allowed (welcome + suggest educational topics)
  if (SIMPLE_GREETING.test(q)) {
    return { decision: 'ALLOWED', reason: 'greeting' };
  }

  // Very short vague prompts -> ask for clarification
  if (AMBIGUOUS_PATTERNS.test(q) || (q.length < 7 && !ALLOWED_EDUCATIONAL_SIGNALS.test(q))) {
    return { decision: 'NEEDS_CLARIFICATION', reason: 'ambiguous_short' };
  }

  const matchedForbidden = FORBIDDEN_TOPICS.filter((t) => {
    if (t.id === 'sports_entertainment' && PRESCHOOL_MOTOR_ACTIVITY.test(q)) {
      return false;
    }
    return t.regex.test(q);
  }).map((t) => t.id);

  const hasAllowedSignal = ALLOWED_EDUCATIONAL_SIGNALS.test(q);

  // If forbidden topic is present:
  if (matchedForbidden.length > 0) {
    // Check if this is genuinely a MIXED message (separate allowed clause + separate forbidden clause)
    const clauses = splitPotentialMixedClauses(raw);
    if (clauses.length >= 2) {
      const allowedClauses = [];
      const forbiddenClauses = [];
      for (const cl of clauses) {
        const clNorm = normScopeText(cl);
        const clForbidden = FORBIDDEN_TOPICS.some((t) => t.regex.test(clNorm));
        const clAllowed = ALLOWED_EDUCATIONAL_SIGNALS.test(clNorm);
        if (clAllowed && !clForbidden) {
          allowedClauses.push(cl);
        } else if (clForbidden) {
          forbiddenClauses.push(cl);
        }
      }
      if (allowedClauses.length > 0 && forbiddenClauses.length > 0) {
        return {
          decision: 'MIXED',
          reason: `mixed_with_${matchedForbidden.join(',')}`,
          cleanedEducationalPart: allowedClauses.join(' — '),
        };
      }
    }

    // Single-clause forbidden topic (even if it mentions "طفل" or "مدرسة"!) -> STRICT OUT_OF_SCOPE
    return {
      decision: 'OUT_OF_SCOPE',
      reason: `forbidden_${matchedForbidden.join(',')}`,
    };
  }

  // No forbidden topic detected: check if clearly within allowed educational/institution domain
  if (hasAllowedSignal) {
    return { decision: 'ALLOWED', reason: 'educational_domain_match' };
  }

  // In Child Safe Mode, allow simple numbers/letters/animals/nature/colors words
  if (
    spaceMode === 'child' &&
    /(اسد|ارنب|قط|تفاح|شمس|قمر|بحر|زهره|شجره|طائر|سمكه|احمر|ازرق|اخضر|اصفر|واحد|اثنان|ثلاثه|اربعه|خمسه|lion|pomme|soleil|rouge|bleu|vert|un|deux|trois|\d)/.test(
      q
    )
  ) {
    return { decision: 'ALLOWED', reason: 'child_learning_content' };
  }

  // If neither allowed educational signals nor forbidden topics matched -> ask for clarification
  return {
    decision: 'NEEDS_CLARIFICATION',
    reason: 'unclear_educational_relevance',
  };
}
