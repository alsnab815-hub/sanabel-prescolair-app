import crypto from 'node:crypto';
import { ensureDbClient } from './dbClient.mjs';

const KEY_LEN = 64;

/**
 * تشفير كلمات المرور بخوارزمية scrypt القياسية مع Salt عشوائي.
 * لا يتم تخزين أي كلمة مرور بصيغة نصية مكشوفة في قاعدة البيانات.
 */
export function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainPassword), salt, KEY_LEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plainPassword, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const actual = crypto.scryptSync(String(plainPassword), salt, KEY_LEN);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

const STABLE_PIN_VAULT_SEED = 'sanabel-preschool-pin-vault-v1';

function derivePinVaultKey(seed) {
  return crypto.createHash('sha256').update(`sanabel_vault_v1:${seed}`).digest();
}

function getPrimaryPinVaultKey() {
  const seed =
    String(process.env.SANABEL_PIN_VAULT_KEY || '').trim() ||
    STABLE_PIN_VAULT_SEED;
  return derivePinVaultKey(seed);
}

function getCandidatePinVaultKeys() {
  const seeds = [];
  const explicit = String(process.env.SANABEL_PIN_VAULT_KEY || '').trim();
  if (explicit) seeds.push(explicit);
  seeds.push(STABLE_PIN_VAULT_SEED);
  const adminPwd = String(process.env.SANABEL_ADMIN_PASSWORD || '').trim();
  if (adminPwd && !seeds.includes(adminPwd)) seeds.push(adminPwd);
  return seeds.map(derivePinVaultKey);
}

/**
 * تشفير رمز الدخول بـ AES-256-GCM بمفتاح ثابت لا يتغير مع التحديثات أو تغيير كلمة مرور المدير،
 * لضمان بقاء بيانات الدخول قابلة للمعاينة والطباعة للإدارة دون ظهورها كـ «مشفّرة» بعد أي تحديث.
 */
export function encryptPinForVault(plainPin) {
  if (!plainPin) return null;
  const key = getPrimaryPinVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plainPin), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `aes256gcm$${iv.toString('hex')}$${tag.toString('hex')}$${encrypted.toString('hex')}`;
}

export function decryptPinFromVault(stored) {
  if (!stored || typeof stored !== 'string' || !stored.startsWith('aes256gcm$')) return null;
  const parts = stored.split('$');
  if (parts.length !== 4) return null;
  const [, ivHex, tagHex, dataHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const data = Buffer.from(dataHex, 'hex');

  for (const key of getCandidatePinVaultKeys()) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const dec = Buffer.concat([decipher.update(data), decipher.final()]);
      return dec.toString('utf8');
    } catch {
      // نجرب المفتاح التالي (دعم كامل للحسابات السابقة دون تغيير أي كلمة مرور)
    }
  }
  return null;
}

/**
 * توليد كلمة مرور مؤقتة قوية وعشوائية (لا تُحفظ كنص مكشوف في قاعدة البيانات إطلاقاً).
 */
export function generateStrongTempPassword(length = 10) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;

  const pick = (charset) => charset[crypto.randomInt(0, charset.length)];
  const chars = [pick(upper), pick(upper), pick(lower), pick(lower), pick(digits), pick(digits)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/**
 * توليد كلمة مرور رقمية فقط (4 أرقام للأطفال / 5 أرقام للمربيات والأساتذة)
 * سهلة القراءة والحفظ والطباعة دون حروف أو رموز، وتُشفّر بـ scrypt قبل الحفظ.
 */
export function generateNumericPin(digits = 4) {
  const min = Math.pow(10, digits - 1);
  const max = Math.pow(10, digits);
  return String(crypto.randomInt(min, max));
}

export function generateChildPin() {
  return generateNumericPin(4);
}

export function generateTeacherPin() {
  return generateNumericPin(5);
}

function cleanNameBase(rawName) {
  return String(rawName || '')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
}

async function generateUniqueNameUsername(db, rawName, fallbackPrefix) {
  const base = cleanNameBase(rawName);
  if (base) {
    for (let suffix = 1; suffix <= 999; suffix++) {
      const candidate = suffix === 1 ? base : `${base} ${suffix}`;
      const norm = candidate.toLowerCase();
      const exists = await db.get(
        'SELECT id FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?',
        norm,
        norm
      );
      if (!exists) return candidate;
    }
  }
  for (let attempt = 0; attempt < 30; attempt++) {
    const num = crypto.randomInt(1000, 9999);
    const candidate = `${fallbackPrefix}-${num}`;
    const exists = await db.get(
      'SELECT id FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?',
      candidate,
      candidate
    );
    if (!exists) return candidate;
  }
  return `${fallbackPrefix}-${crypto.randomBytes(3).toString('hex')}`;
}

const NAME_PARTICLES = new Set(['el', 'al', 'ben', 'ait', 'ed', 'oulad', 'nait', 'de', 'la', 'le']);

/**
 * استخراج كلمة واحدة فقط من اسم الطفل لتكون أساس اسم المستخدم (بدون مسافات أو أسماء مركبة).
 * مثال: "EL ABDI GHITA" -> "GHITA" ، "AHMED EL AMRANI" -> "AMRANI" أو "AHMED".
 */
export function extractSingleWordFromChildName(rawName) {
  const cleaned = cleanNameBase(rawName);
  if (!cleaned) return '';
  const tokens = cleaned
    .split(/[\s\-_.'’]+/)
    .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean);
  if (tokens.length === 0) return '';
  // نختار الكلمة الأخيرة غير الأداة (غالباً الاسم الشخصي في اللوائح) أو أول كلمة متاحة
  for (let i = tokens.length - 1; i >= 0; i--) {
    if (!NAME_PARTICLES.has(tokens[i].toLowerCase()) && tokens[i].length >= 2) {
      return tokens[i];
    }
  }
  return tokens[tokens.length - 1];
}

/**
 * توليد اسم مستخدم تلقائي للطفل/ولي الأمر يتكون من كلمة واحدة فقط مع معالجة التكرار
 * بإضافة أرقام بسيطة مباشرة بدون مسافات (مثال: AHMED, AHMED2, AHMED3).
 */
export async function generateParentUsername(dbOrRaw, childFullName = '', excludeUserId = null) {
  const db = ensureDbClient(dbOrRaw);
  const base = extractSingleWordFromChildName(childFullName);
  if (base) {
    for (let suffix = 1; suffix <= 9999; suffix++) {
      const candidate = suffix === 1 ? base : `${base}${suffix}`;
      const norm = candidate.toLowerCase();
      const exists = excludeUserId
        ? await db.get(
            'SELECT id FROM users WHERE id != ? AND (LOWER(username) = ? OR LOWER(email) = ?)',
            excludeUserId,
            norm,
            norm
          )
        : await db.get(
            'SELECT id FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?',
            norm,
            norm
          );
      if (!exists) return candidate;
    }
  }
  for (let attempt = 0; attempt < 30; attempt++) {
    const num = crypto.randomInt(1000, 9999);
    const candidate = `sanabel${num}`;
    const exists = await db.get(
      'SELECT id FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?',
      candidate,
      candidate
    );
    if (!exists) return candidate;
  }
  return `sanabel${crypto.randomBytes(3).toString('hex')}`;
}

/**
 * توليد اسم مستخدم تلقائي للمربية أو الأستاذ يكون اسمه نفسه مع معالجة بسيطة للتكرار.
 */
export async function generateTeacherUsername(dbOrRaw, teacherFullName = '') {
  const db = ensureDbClient(dbOrRaw);
  return generateUniqueNameUsername(db, teacherFullName, 'prof');
}

// =============================================================================
// إعدادات الأمان والإنتاج (المرحلة الرابعة)
// =============================================================================

export function normalizeLoginIdentifier(raw) {
  return String(raw || '')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * تحديد ما إذا كان الطلب يعمل عبر HTTPS (مباشرة أو خلف Proxy مثل Render/SKYHOST).
 * يدعم COOKIE_SECURE=auto|true|false ويحافظ على التوافق مع التطوير المحلي HTTP.
 */
export function isHttpsRequest(req) {
  const mode = String(process.env.COOKIE_SECURE || 'auto').trim().toLowerCase();
  if (mode === 'false') return false;
  if (mode === 'true') return true;
  if (req?.socket?.encrypted) return true;
  const fwdProto = String(req?.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (fwdProto === 'https') return true;
  return false;
}

/**
 * بناء كوكي الجلسة الآمن مع تفعيل Secure تلقائياً عند العمل عبر HTTPS.
 * - عند maxAge === null: كوكي جلسة مؤقتة ينتهي تلقائياً عند إغلاق المتصفح (خيار التذكر غير مفعّل).
 * - عند maxAge > 0: كوكي دائم آمن HttpOnly لمدة الجلسة (خيار "تذكر بيانات تسجيل الدخول" مفعّل).
 * - عند maxAge === 0: حذف الكوكي فوراً عند تسجيل الخروج.
 */
export function buildSessionCookie(token, { isHttps = false, maxAge = null } = {}) {
  const value = token ? encodeURIComponent(token) : '';
  const parts = [
    `sanabel_sid=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (typeof maxAge === 'number' && Number.isFinite(maxAge)) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`);
  }
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

/**
 * استخراج عنوان IP الخاص بالعميل (مع دعم X-Forwarded-For خلف Render/Proxy).
 */
export function getClientIp(req) {
  const xff = String(req?.headers?.['x-forwarded-for'] || '').trim();
  if (xff) {
    const first = xff.split(',')[0].trim();
    if (first) return first;
  }
  return req?.socket?.remoteAddress || 'unknown';
}

/**
 * محدد معدل محاولات تسجيل الدخول (Rate Limiter) لحماية المصادقة من التخمين المتكرر.
 */
export function createLoginRateLimiter({
  windowMs = Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  maxAttempts = Number(process.env.LOGIN_RATE_LIMIT_MAX || 5),
  maxIpAttempts = Number(process.env.LOGIN_RATE_LIMIT_IP_MAX || 60),
} = {}) {
  const pairBuckets = new Map();
  const ipBuckets = new Map();

  const prune = (map, now) => {
    for (const [k, entry] of map.entries()) {
      if (now >= entry.resetAt) map.delete(k);
    }
  };

  const getBucket = (map, key, now) => {
    const cur = map.get(key);
    if (!cur || now >= cur.resetAt) {
      return { count: 0, resetAt: now + windowMs };
    }
    return cur;
  };

  return {
    check(ip, identifier = '') {
      const now = Date.now();
      if (pairBuckets.size > 5000) prune(pairBuckets, now);
      if (ipBuckets.size > 5000) prune(ipBuckets, now);

      const pairKey = `${ip}::${String(identifier || '').toLowerCase()}`;
      const pair = getBucket(pairBuckets, pairKey, now);
      if (pair.count >= maxAttempts) {
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Math.ceil((pair.resetAt - now) / 1000)),
        };
      }

      const ipEntry = getBucket(ipBuckets, ip, now);
      if (ipEntry.count >= maxIpAttempts) {
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Math.ceil((ipEntry.resetAt - now) / 1000)),
        };
      }

      return { allowed: true, retryAfterSec: 0 };
    },
    recordFailure(ip, identifier = '') {
      const now = Date.now();
      const pairKey = `${ip}::${String(identifier || '').toLowerCase()}`;
      const pair = getBucket(pairBuckets, pairKey, now);
      pair.count += 1;
      pairBuckets.set(pairKey, pair);

      const ipEntry = getBucket(ipBuckets, ip, now);
      ipEntry.count += 1;
      ipBuckets.set(ip, ipEntry);
    },
    recordSuccess(ip, identifier = '') {
      const pairKey = `${ip}::${String(identifier || '').toLowerCase()}`;
      pairBuckets.delete(pairKey);
    },
  };
}

/**
 * ترويسات أمان HTTP القياسية لكل استجابة (API وملفات ثابتة).
 */
export function buildSecurityHeaders({ isHttps = false } = {}) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'X-XSS-Protection': '0',
  };
  if (isHttps) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  return headers;
}

/**
 * ترويسات CORS الصارمة (قائمة أصول مسموحة محددة فقط — لا wildcard *).
 */
export function buildCorsHeaders(req, allowedOrigins = []) {
  const origin = String(req?.headers?.origin || '').trim();
  if (!origin || allowedOrigins.length === 0) return {};
  if (!allowedOrigins.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    Vary: 'Origin',
  };
}

/**
 * منع الوصول العام إلى ملفات النسخ الاحتياطي، قواعد البيانات، وملفات البيئة والأسرار.
 */
export function isBlockedPublicPath(pathname) {
  let decoded = String(pathname || '');
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return true;
  }
  if (decoded.includes('\0') || decoded.includes('..') || decoded.includes('\\')) {
    return true;
  }
  const lower = decoded.toLowerCase();
  if (
    /^\/(backups|data|server|supabase|node_modules)(\/|$)/.test(lower) ||
    /\/\.(env|git|htaccess|npmrc)/i.test(lower) ||
    /\.(sqlite|sqlite-wal|sqlite-shm|db|sql|env|pem|key)$/i.test(lower)
  ) {
    return true;
  }
  return false;
}

/**
 * تنقية رسائل الأخطاء قبل كتابتها في سجلات الخادم لمنع تسريب أي أسرار أو كلمات مرور.
 */
export function sanitizeErrorForLog(err) {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err || '');
  return raw
    .replace(/(postgresql?:\/\/[^:@\s]+):([^@\s]+)@/gi, '$1:***@')
    .replace(/scrypt\$[0-9a-f]+\$[0-9a-f]+/gi, 'scrypt$***')
    .replace(/sb_secret_[A-Za-z0-9_\-.]+/gi, 'sb_secret_***')
    .replace(/Bearer\s+[A-Za-z0-9_\-.]+/gi, 'Bearer ***')
    .replace(/sanabel_sid=[^;\s]+/gi, 'sanabel_sid=***')
    .replace(/(password|passwd|secret|token)\s*[:=]\s*[^\s,;]+/gi, '$1=***');
}
