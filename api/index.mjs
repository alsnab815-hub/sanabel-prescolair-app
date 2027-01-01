import { URL } from 'node:url';
import { openConfiguredDatabase } from '../server/database.mjs';
import { createSanabelRequestHandler } from '../server/app.mjs';
import { classifyPostgresError, parseSafePostgresConfig } from '../server/pgAdapter.mjs';
import { sanitizeErrorForLog } from '../server/security.mjs';

export const config = {
  api: {
    bodyParser: false,
  },
};

let cachedContextPromise = null;

async function getServerlessHandler() {
  if (!cachedContextPromise) {
    cachedContextPromise = openConfiguredDatabase({
      driver: 'postgres',
      requireTables: true,
      pgPoolMax: Number(process.env.PG_POOL_MAX || 5),
      connectionTimeoutMillis: 15_000,
    })
      .then((configured) => ({
        configured,
        handle: createSanabelRequestHandler(configured.db),
      }))
      .catch((err) => {
        cachedContextPromise = null;
        throw err;
      });
  }
  return cachedContextPromise;
}

/**
 * استعادة المسار الأصلي /api/... بعد إعادة توجيه vercel.json (/api/(.*) -> /api/index.mjs?__path=$1)
 * مع المحافظة على جميع معاملات الاستعلام الأصلية (مثل childId وperiodId وschoolYearId).
 */
function normalizeVercelApiUrl(rawUrl) {
  const parsed = new URL(rawUrl || '/api', 'http://localhost');
  const forwardedPath = parsed.searchParams.get('__path');
  if (forwardedPath !== null) {
    parsed.searchParams.delete('__path');
    const cleanSuffix = forwardedPath.replace(/^\/+/, '');
    const qs = parsed.searchParams.toString();
    return `/api/${cleanSuffix}${qs ? `?${qs}` : ''}`;
  }
  if (parsed.pathname === '/api/index' || parsed.pathname === '/api/index.mjs') {
    const qs = parsed.searchParams.toString();
    return `/api${qs ? `?${qs}` : ''}`;
  }
  return rawUrl || '/api';
}

/**
 * فحص تشخيصي آمن لإعدادات البيئة دون كشف أي كلمة مرور أو اسم مستخدم أو رابط سري.
 */
function buildSafeEnvDiagnostics() {
  const hasDatabaseUrl = Boolean(String(process.env.DATABASE_URL || '').trim());
  const dbDriver = String(process.env.DB_DRIVER || 'postgres').trim().toLowerCase();
  let urlFormatValid = false;
  let targetHost = null;
  let targetPort = null;
  if (hasDatabaseUrl) {
    try {
      const cfg = parseSafePostgresConfig(process.env.DATABASE_URL);
      urlFormatValid = true;
      targetHost = cfg.host;
      targetPort = cfg.port;
    } catch {
      urlFormatValid = false;
    }
  }
  return {
    hasDatabaseUrl,
    urlFormatValid,
    dbDriver,
    targetHost,
    targetPort,
    vercelRegion: process.env.VERCEL_REGION || null,
  };
}

export default async function handler(req, res) {
  const normalizedUrl = normalizeVercelApiUrl(req.url);
  req.url = normalizedUrl;

  // فحص صحة وتشخيص آمن على /api/health حتى لو تعذّر اتصال قاعدة البيانات (دون كشف أي أسرار)
  if (
    (req.method || 'GET').toUpperCase() === 'GET' &&
    normalizedUrl.split('?')[0] === '/api/health'
  ) {
    const envDiag = buildSafeEnvDiagnostics();
    try {
      const { handle } = await getServerlessHandler();
      await handle(req, res);
      return;
    } catch (err) {
      const diag = classifyPostgresError(err);
      console.error('[SANABEL VERCEL HEALTH ERROR]', diag.diagnosticCode, sanitizeErrorForLog(err));
      if (!res.headersSent) {
        res.writeHead(503, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(
          JSON.stringify({
            ok: false,
            institution: 'Institution Al-Sanabel',
            dbConnected: false,
            diagnosticCode: diag.diagnosticCode,
            pgCode: diag.pgCode,
            hint: diag.safeHint,
            env: envDiag,
          })
        );
      }
      return;
    }
  }

  try {
    const { handle } = await getServerlessHandler();
    await handle(req, res);
  } catch (err) {
    const diag = classifyPostgresError(err);
    console.error('[SANABEL VERCEL API ERROR]', diag.diagnosticCode, sanitizeErrorForLog(err));
    if (!res.headersSent) {
      res.writeHead(500, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(
        JSON.stringify({
          error: `${diag.safeHint} (${diag.diagnosticCode})`,
          diagnosticCode: diag.diagnosticCode,
          pgCode: diag.pgCode,
        })
      );
    }
  }
}

export async function closeVercelPoolForTests() {
  if (!cachedContextPromise) return;
  try {
    const ctx = await cachedContextPromise;
    await ctx.configured.close();
  } catch {
    // ignore
  } finally {
    cachedContextPromise = null;
  }
}
