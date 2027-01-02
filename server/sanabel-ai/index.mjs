/**
 * Sanabel AI — Central Orchestrator (RBAC, Rate Limits, Child Safety, Governance & Cost Monitoring)
 */
import crypto from 'node:crypto';
import { buildScopedAiContext } from './contextBuilder.mjs';
import { generateSanabelAiReply, getActiveAiProviderInfo } from './provider.mjs';
import {
  classifySanabelScope,
  STANDARD_CLARIFICATION_MESSAGE,
  STANDARD_OUT_OF_SCOPE_MESSAGE,
} from './scopeGuard.mjs';

const burstLimiter = new Map(); // userId -> timestamps[] within last 60s
const MAX_BURST_PER_MINUTE = Number(process.env.SANABEL_AI_BURST_LIMIT || 12);

const CHILD_BLOCKED_PATTERNS =
  /(عنف|سلاح|قتل|دم|مخدر|كحول|سياس|حرب|كلمة مرور|باسورد|هاتف|رقم الهاتف|عنوان المنزل|بطاقة بنكية|violence|arme|drogue|mot de passe|adresse|telephone|credit card)/i;

const ADMIN_SENSITIVE_ACTION_PATTERNS =
  /(احذف|حذف جميع|امسح|غيّر كلمة مرور|تغيير الصلاحيات|عطّل حساب|supprimer|delete all|drop table|truncate|alter table|reset password)/i;

export async function getAiSettings(db) {
  const row = await db.get('SELECT * FROM ai_settings WHERE id = 1');
  if (!row) {
    return {
      isEnabled: true,
      allowTeacher: true,
      allowParent: true,
      allowChild: true,
      dailyLimitAdmin: 150,
      dailyLimitTeacher: 60,
      dailyLimitParent: 30,
      dailyLimitChild: 25,
      retentionDays: 30,
    };
  }
  return {
    isEnabled: Boolean(row.is_enabled),
    allowTeacher: Boolean(row.allow_teacher),
    allowParent: Boolean(row.allow_parent),
    allowChild: Boolean(row.allow_child),
    dailyLimitAdmin: Number(row.daily_limit_admin ?? 150),
    dailyLimitTeacher: Number(row.daily_limit_teacher ?? 60),
    dailyLimitParent: Number(row.daily_limit_parent ?? 30),
    dailyLimitChild: Number(row.daily_limit_child ?? 25),
    retentionDays: Number(row.retention_days ?? 30),
  };
}

export function resolveAuthorizedSpaceMode(userRole, requestedMode) {
  const req = String(requestedMode || '').trim();
  if (userRole === 'admin') {
    if (['admin', 'teacher', 'parent', 'child'].includes(req)) return req;
    return 'admin';
  }
  if (userRole === 'teacher') {
    // Teacher can NEVER escalate to admin or access parent space
    return 'teacher';
  }
  if (userRole === 'parent') {
    // Parent can use parent space or safe child space only
    return req === 'child' ? 'child' : 'parent';
  }
  return 'parent';
}

function checkBurstLimit(userId) {
  const now = Date.now();
  const list = (burstLimiter.get(userId) || []).filter((t) => now - t < 60_000);
  if (list.length >= MAX_BURST_PER_MINUTE) {
    return false;
  }
  list.push(now);
  burstLimiter.set(userId, list);
  return true;
}

export async function handleSanabelAiChat(db, { user, requestedSpaceMode, message, history }) {
  const cleanMessage = String(message || '').trim().slice(0, 1200);
  if (!cleanMessage) {
    return { status: 400, body: { error: 'يرجى كتابة سؤالك أولاً.' } };
  }

  const spaceMode = resolveAuthorizedSpaceMode(user.role, requestedSpaceMode);
  const settings = await getAiSettings(db);

  if (!settings.isEnabled && user.role !== 'admin') {
    return {
      status: 503,
      body: { error: 'المساعد الذكي Sanabel AI متوقف مؤقتاً من طرف إدارة المؤسسة.' },
    };
  }
  if (spaceMode === 'teacher' && !settings.allowTeacher && user.role !== 'admin') {
    return { status: 403, body: { error: 'المساعد الذكي غير مفعّل حالياً لفضاء المربية.' } };
  }
  if (spaceMode === 'parent' && !settings.allowParent && user.role !== 'admin') {
    return { status: 403, body: { error: 'المساعد الذكي غير مفعّل حالياً لفضاء ولي الأمر.' } };
  }
  if (spaceMode === 'child' && !settings.allowChild && user.role !== 'admin') {
    return { status: 403, body: { error: 'وضع الطفل الآمن غير مفعّل حالياً.' } };
  }

  if (!checkBurstLimit(user.id)) {
    return {
      status: 429,
      body: { error: 'تم إرسال عدة أسئلة بسرعة كبيرة. يرجى الانتظار دقيقة واحدة ثم المحاولة مجدداً.' },
    };
  }

  // Daily limit check (per user)
  const limitMap = {
    admin: settings.dailyLimitAdmin,
    teacher: settings.dailyLimitTeacher,
    parent: settings.dailyLimitParent,
    child: settings.dailyLimitChild,
  };
  const dailyLimit = limitMap[spaceMode] ?? 30;
  const todayIsoStart = new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z';
  const usedRow = await db.get(
    `SELECT COUNT(*) AS cnt FROM ai_usage_logs WHERE user_id = ? AND created_at >= ?`,
    user.id,
    todayIsoStart
  );
  const usedToday = Number(usedRow?.cnt || 0);
  if (usedToday >= dailyLimit) {
    return {
      status: 429,
      body: {
        error: `لقد بلغت الحد اليومي المسموح به لأسئلة Sanabel AI (${dailyLimit} سؤالاً اليوم). يتجدد الرصيد تلقائياً غداً.`,
      },
    };
  }

  // Child Safe Mode strict guardrail
  if (spaceMode === 'child' && CHILD_BLOCKED_PATTERNS.test(cleanMessage)) {
    return {
      status: 200,
      body: {
        reply:
          'يا بطل 🌟 هذا الفضاء مخصّص فقط للألعاب التعليمية الممتعة مثل الحروف والأرقام والألغاز! هيا نلعب معاً: هل تريد تعلّم حرف جديد أم حلّ لغز لطيف؟',
        spaceMode,
        provider: 'sanabel_guardrail',
        model: 'child-safety-v1',
        remainingToday: Math.max(0, dailyLimit - usedToday),
      },
    };
  }

  // Admin read-only guardrail (prevent destructive actions via chat)
  if (spaceMode === 'admin' && ADMIN_SENSITIVE_ACTION_PATTERNS.test(cleanMessage)) {
    return {
      status: 200,
      body: {
        reply:
          '🔒 حفاظاً على أمان قاعدة بيانات المؤسسة، لا ينفّذ **Sanabel AI** عمليات الحذف أو تعديل الحسابات أو تغيير الصلاحيات أو كلمات المرور عبر المحادثة. يمكنك تنفيذ هذه العمليات بأمان وتأكيد مباشر من لوحة الإدارة.',
        spaceMode,
        scopeDecision: 'OUT_OF_SCOPE',
        provider: 'sanabel_guardrail',
        model: 'admin-readonly-v1',
        remainingToday: Math.max(0, dailyLimit - usedToday),
      },
    };
  }

  // Strict Domain Scope Classification (BEFORE DB context & BEFORE any LLM call)
  const scope = classifySanabelScope(cleanMessage, spaceMode);
  if (scope.decision === 'OUT_OF_SCOPE') {
    return {
      status: 200,
      body: {
        reply: STANDARD_OUT_OF_SCOPE_MESSAGE,
        spaceMode,
        scopeDecision: 'OUT_OF_SCOPE',
        scopeReason: scope.reason,
        provider: 'sanabel_scope_guard',
        model: 'scope-classifier-v1',
        usedDbContext: false,
        remainingToday: Math.max(0, dailyLimit - usedToday),
      },
    };
  }

  if (scope.decision === 'NEEDS_CLARIFICATION') {
    return {
      status: 200,
      body: {
        reply: STANDARD_CLARIFICATION_MESSAGE,
        spaceMode,
        scopeDecision: 'NEEDS_CLARIFICATION',
        scopeReason: scope.reason,
        provider: 'sanabel_scope_guard',
        model: 'scope-classifier-v1',
        usedDbContext: false,
        remainingToday: Math.max(0, dailyLimit - usedToday),
      },
    };
  }

  const effectiveMessage =
    scope.decision === 'MIXED' && scope.cleanedEducationalPart
      ? scope.cleanedEducationalPart
      : cleanMessage;

  const { usedDbContext, summary } = await buildScopedAiContext(db, {
    user,
    spaceMode,
    message: effectiveMessage,
  });

  const safeHistory = Array.isArray(history)
    ? history
        .slice(-6)
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string')
    : [];

  const result = await generateSanabelAiReply({
    spaceMode,
    message: effectiveMessage,
    history: safeHistory,
    contextSummary: summary,
  });

  const finalReply =
    scope.decision === 'MIXED'
      ? `${result.reply}\n\n_(ملاحظة: تمت الإجابة فقط عن الجزء التربوي المرتبط باختصاص مؤسسة السنابل وتجاهل الجزء الخارج عن النطاق)._`
      : result.reply;

  const logId = `ail_${crypto.randomBytes(6).toString('hex')}`;
  await db.run(
    `INSERT INTO ai_usage_logs
     (id, user_id, user_role, space_mode, provider, model, prompt_tokens, completion_tokens, estimated_cost_usd, used_db_context, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    logId,
    user.id,
    user.role,
    spaceMode,
    result.provider,
    result.model,
    result.promptTokens,
    result.completionTokens,
    result.estimatedCostUsd,
    usedDbContext,
    new Date().toISOString()
  );

  return {
    status: 200,
    body: {
      reply: finalReply,
      spaceMode,
      scopeDecision: scope.decision,
      provider: result.provider,
      model: result.model,
      usedDbContext,
      remainingToday: Math.max(0, dailyLimit - (usedToday + 1)),
    },
  };
}

export async function getAdminAiGovernance(db) {
  const settings = await getAiSettings(db);
  const providerInfo = getActiveAiProviderInfo();

  // Auto-prune old logs beyond retention_days (keeps DB lightweight!)
  const cutoff = new Date(Date.now() - settings.retentionDays * 86_400_000).toISOString();
  await db.run('DELETE FROM ai_usage_logs WHERE created_at < ?', cutoff).catch(() => {});

  const todayIsoStart = new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z';
  const [totals, todayTotals, bySpace] = await Promise.all([
    db.get(
      `SELECT COUNT(*) AS total_requests,
              COALESCE(SUM(prompt_tokens + completion_tokens), 0) AS total_tokens,
              COALESCE(SUM(estimated_cost_usd), 0) AS total_cost_usd
       FROM ai_usage_logs`
    ),
    db.get(
      `SELECT COUNT(*) AS today_requests,
              COALESCE(SUM(estimated_cost_usd), 0) AS today_cost_usd
       FROM ai_usage_logs WHERE created_at >= ?`,
      todayIsoStart
    ),
    db.all(
      `SELECT space_mode, COUNT(*) AS cnt FROM ai_usage_logs GROUP BY space_mode`
    ),
  ]);

  return {
    settings,
    providerInfo,
    usage: {
      totalRequests: Number(totals?.total_requests || 0),
      totalTokens: Number(totals?.total_tokens || 0),
      totalCostUsd: Number(Number(totals?.total_cost_usd || 0).toFixed(4)),
      todayRequests: Number(todayTotals?.today_requests || 0),
      todayCostUsd: Number(Number(todayTotals?.today_cost_usd || 0).toFixed(4)),
      bySpace: bySpace.map((r) => ({ spaceMode: r.space_mode, count: Number(r.cnt || 0) })),
    },
  };
}
