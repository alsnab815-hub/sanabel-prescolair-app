import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import vercelHandler, { closeVercelPoolForTests } from '../api/index.mjs';
import { classifyPostgresError, parseSafePostgresConfig } from './pgAdapter.mjs';

function loadDotEnvIfPresent() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

async function invokeVercel({ method = 'GET', url, headers = {}, body, preParsedBody } = {}) {
  const rawBody = body !== undefined ? JSON.stringify(body) : '';
  const stream = Readable.from(rawBody ? [Buffer.from(rawBody, 'utf8')] : []);
  stream.method = method;
  stream.url = url;
  stream.headers = {
    'x-forwarded-proto': 'https',
    ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    ...headers,
  };
  stream.socket = { encrypted: true, remoteAddress: '127.0.0.1' };
  if (preParsedBody !== undefined) {
    stream.body = preParsedBody;
  }

  let statusCode = 200;
  let resHeaders = {};
  const chunks = [];
  let finished = false;

  const res = {
    get headersSent() {
      return finished;
    },
    writeHead(code, hdrs = {}) {
      statusCode = code;
      resHeaders = Object.fromEntries(
        Object.entries(hdrs).map(([k, v]) => [k.toLowerCase(), v])
      );
      return res;
    },
    end(chunk) {
      if (chunk !== undefined && chunk !== null) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8'));
      }
      finished = true;
    },
  };

  await vercelHandler(stream, res);
  const buf = Buffer.concat(chunks);
  let json = null;
  try {
    json = JSON.parse(buf.toString('utf8'));
  } catch {
    json = null;
  }
  return { status: statusCode, headers: resHeaders, buffer: buf, json };
}

async function main() {
  loadDotEnvIfPresent();
  if (!process.env.DATABASE_URL) {
    console.error('[VERCEL-TEST] DATABASE_URL غير مضبوط في .env');
    process.exit(1);
  }

  console.log('=== Vercel Serverless Adapter Live Verification (Supabase PostgreSQL) ===');

  // 0. اختبار تحليل DATABASE_URL المرن (علامات تنصيص، بادئة DATABASE_URL=، ?sslmode=require، @ داخل كلمة المرور)
  const c1 = parseSafePostgresConfig(
    '  "DATABASE_URL=postgresql://postgres.ref:MyP@ss#123@aws-1-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require"  '
  );
  assert.equal(c1.host, 'aws-1-eu-west-1.pooler.supabase.com');
  assert.equal(c1.port, 5432);
  assert.equal(c1.user, 'postgres.ref');
  assert.equal(c1.password, 'MyP@ss#123');
  assert.equal(c1.database, 'postgres');

  // اختبار التشخيص الآمن عند غياب DATABASE_URL دون كشف أي أسرار
  const savedDbUrl = process.env.DATABASE_URL;
  try {
    delete process.env.DATABASE_URL;
    const missingHealth = await invokeVercel({ url: '/api/index.mjs?__path=health' });
    assert.equal(missingHealth.status, 503);
    assert.equal(missingHealth.json.diagnosticCode, 'MISSING_DATABASE_URL');
    assert.equal(missingHealth.json.env.hasDatabaseUrl, false);
    assert.ok(!JSON.stringify(missingHealth.json).includes('password'));
  } finally {
    process.env.DATABASE_URL = savedDbUrl;
  }
  const authDiag = classifyPostgresError({ code: '28P01', message: 'password authentication failed' });
  assert.equal(authDiag.diagnosticCode, 'AUTH_FAILED');
  console.log('✓ [0/6] تحليل DATABASE_URL المرن (sslmode/quotes/@) والتشخيص الآمن يعملان بدقة');

  try {
    // 1. GET /api/health عبر إعادة توجيه vercel.json
    const health = await invokeVercel({ url: '/api/index.mjs?__path=health' });
    assert.equal(health.status, 200);
    assert.equal(health.json.ok, true);
    assert.equal(health.json.driver, 'postgres');
    console.log('✓ [1/6] GET /api/health يعمل عبر Vercel rewrite ومتصل بـ postgres');

    // 2. GET /api/institution وGET /api/institution/logo
    const inst = await invokeVercel({ url: '/api/index.mjs?__path=institution' });
    assert.equal(inst.status, 200);
    assert.ok(inst.json.institution.nameAr);

    const logo = await invokeVercel({ url: '/api/index.mjs?__path=institution/logo' });
    assert.ok(logo.status === 200 || logo.status === 204);
    if (logo.status === 200) {
      assert.ok(String(logo.headers['content-type'] || '').startsWith('image/'));
    }
    console.log('✓ [2/6] GET /api/institution و/api/institution/logo يعملان عبر Vercel adapter');

    // 3. POST /api/auth/login (محاكاة raw stream + تحقق من Secure cookie)
    const adminPass = process.env.SANABEL_ADMIN_PASSWORD || 'Sanabel@2026';
    const login = await invokeVercel({
      method: 'POST',
      url: '/api/index.mjs?__path=auth/login',
      body: { identifier: 'admin@alsanabel.ma', password: adminPass },
    });
    assert.equal(login.status, 200, 'POST /api/auth/login must return 200 (never 405)');
    assert.ok(login.json.token, 'Login must return session token');
    assert.ok(
      String(login.headers['set-cookie'] || '').includes('Secure'),
      'Vercel HTTPS login must set Secure cookie'
    );
    const token = login.json.token;
    console.log('✓ [3/6] POST /api/auth/login يعمل (200 OK بدون 405) مع كوكي Secure');

    // 4. POST /api/auth/login مع req.body محلل مسبقاً من Vercel + التحقق من /api/auth/me
    const me = await invokeVercel({
      method: 'GET',
      url: '/api/index.mjs?__path=auth/me',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(me.status, 200);
    assert.equal(me.json.user.role, 'admin');

    const badPreParsed = await invokeVercel({
      method: 'POST',
      url: '/api/index.mjs?__path=auth/login',
      preParsedBody: { identifier: 'nonexistent@test.local', password: 'wrong' },
    });
    assert.equal(badPreParsed.status, 401, 'Pre-parsed req.body must be handled cleanly');
    console.log('✓ [4/6] استمرارية الجلسة (/api/auth/me) ومعالجة req.body المحلل مسبقاً تعملان');

    // 5. الحفاظ على query params الإضافية إلى جانب __path
    const boot = await invokeVercel({
      method: 'GET',
      url: '/api/index.mjs?__path=admin/bootstrap',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(boot.status, 200);
    const firstChild = boot.json.children[0];
    if (firstChild) {
      const rep = await invokeVercel({
        method: 'GET',
        url: `/api/index.mjs?__path=admin/reports/child&childId=${encodeURIComponent(firstChild.id)}`,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(rep.status, 200, 'Query params alongside __path must be preserved');
      assert.ok(Array.isArray(rep.json.sections));
    }
    console.log('✓ [5/6] مسارات الإدارة ومعاملات الاستعلام (?childId=...) محفوظة بالكامل');

    // 6. تسجيل الخروج وتنظيف الجلسة الاختبارية
    const logout = await invokeVercel({
      method: 'POST',
      url: '/api/index.mjs?__path=auth/logout',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(logout.status, 200);
    console.log('✓ [6/6] POST /api/auth/logout نظّف الجلسة الاختبارية بنجاح');

    console.log('\n=======================================================');
    console.log('ALL VERCEL SERVERLESS ADAPTER TESTS PASSED (6/6)');
    console.log('=======================================================');
  } finally {
    await closeVercelPoolForTests();
  }
}

main().catch((err) => {
  console.error('[VERCEL-TEST FAILED]', err);
  process.exit(1);
});
