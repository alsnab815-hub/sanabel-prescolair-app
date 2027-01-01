import { URL } from 'node:url';
import { openConfiguredDatabase } from '../server/database.mjs';
import { createSanabelRequestHandler } from '../server/app.mjs';
import { sanitizeErrorForLog } from '../server/security.mjs';

export const config = {
  api: {
    bodyParser: false,
  },
};

let cachedContextPromise = null;

async function getServerlessHandler() {
  if (!cachedContextPromise) {
    // حجم مجمع اتصالات متوازن لبيئة Vercel Serverless + Supabase Session Pooler
    if (!process.env.PG_POOL_MAX) {
      process.env.PG_POOL_MAX = '5';
    }
    cachedContextPromise = openConfiguredDatabase({
      driver: 'postgres',
      requireTables: true,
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

export default async function handler(req, res) {
  try {
    req.url = normalizeVercelApiUrl(req.url);
    const { handle } = await getServerlessHandler();
    await handle(req, res);
  } catch (err) {
    console.error('[SANABEL VERCEL API ERROR]', sanitizeErrorForLog(err));
    if (!res.headersSent) {
      res.writeHead(500, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(
        JSON.stringify({
          error:
            'تعذّر الاتصال بخادم قاعدة البيانات السحابية. يرجى التحقق من متغيرات البيئة DATABASE_URL في Vercel.',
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
