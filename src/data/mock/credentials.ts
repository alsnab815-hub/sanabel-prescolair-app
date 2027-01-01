const SAFE_ALPHA = 'abcdefghjkmnpqrstuvwxyz';
const SAFE_UPPER = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const SAFE_DIGITS = '23456789';

/**
 * توليد كلمة مرور مؤقتة واضحة وسهلة القراءة (تستبعد الأحرف الملتبسة مثل O/0 و I/l/1).
 * في بيئة الإنتاج (Supabase) تُشفَّر وتُعرض للمدير مرة واحدة فقط عند الإنشاء أو إعادة التعيين.
 */
export function generateTemporaryPassword(length = 9): string {
  const chars = [
    SAFE_UPPER[randomInt(SAFE_UPPER.length)],
    SAFE_DIGITS[randomInt(SAFE_DIGITS.length)],
  ];
  const pool = SAFE_ALPHA + SAFE_DIGITS;
  while (chars.length < length) {
    chars.push(pool[randomInt(pool.length)]);
  }
  return shuffle(chars).join('');
}

function randomInt(max: number): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % max;
  }
  return Math.floor(Math.random() * max);
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * توليد اسم مستخدم فريد بدون أي بريد إلكتروني وهمي.
 */
export function generateUsername(
  prefix: 'm' | 'p' | 'admin',
  codeHint: string,
  existingUsernames: Set<string>
): string {
  const cleaned = codeHint
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const base = `${prefix}_${cleaned || 'user'}`;
  if (!existingUsernames.has(base)) return base;

  let i = 2;
  while (existingUsernames.has(`${base}_${i}`)) {
    i += 1;
  }
  return `${base}_${i}`;
}

/**
 * تجزئة بسيطة خاصة بوضع المحاكاة المحلي فقط (mock).
 * في بيئة الإنتاج (Supabase) يُستخدم bcrypt/argon2 على الخادم عبر Edge Function.
 */
export function hashMockPassword(plain: string): string {
  const salted = `sanabel_local_v2::${plain}`;
  let h1 = 0xdeadbeef ^ salted.length;
  let h2 = 0x41c6ce57 ^ salted.length;
  for (let i = 0; i < salted.length; i += 1) {
    const ch = salted.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `mock$${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}
