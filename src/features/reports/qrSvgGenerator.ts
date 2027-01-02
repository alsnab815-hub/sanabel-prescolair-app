/**
 * مولّد رمز استجابة سريعة (QR Code) خفيف بصيغة SVG دون أي مكتبات خارجية (0 بايت تخزين).
 * يدعم معيار ISO/IEC 18004 (الإصدارات 1 إلى 5، مستوى تصحيح الأخطاء L، وضع البايت UTF-8 حتى 106 بايت).
 */

interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecCodewords: number;
  alignCenters: number[];
}

const VERSIONS: QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecCodewords: 7, alignCenters: [] },
  { version: 2, size: 25, dataCodewords: 34, ecCodewords: 10, alignCenters: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecCodewords: 15, alignCenters: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecCodewords: 20, alignCenters: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecCodewords: 26, alignCenters: [6, 30] },
];

// جداول حقل غالوا GF(256) لمعيار QR (كثيرة الحدود 0x11D)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    for (let j = 0; j < ecCount - 1; j++) {
      res[j] = res[j + 1];
    }
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

function computeFormatBits(ecBits: number, maskPattern: number): number {
  const data = (ecBits << 3) | maskPattern;
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

function buildQrMatrix(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSIONS.find((v) => bytes.length + 2 <= v.dataCodewords);
  if (!spec) return null;

  const { size, dataCodewords, ecCodewords, alignCenters } = spec;

  // 1. بناء تيار البتات: وضع البايت (0100) + الطول (8 بت) + البيانات + المنـهي + الحشو
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxDataBits = dataCodewords * 8;
  const terminatorLen = Math.min(4, maxDataBits - bits.length);
  pushBits(0, terminatorLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(dataCodewords);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
    dataBytes[i] = byte;
  }
  const padBytes = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < dataCodewords; i++, p++) {
    dataBytes[i] = padBytes[p % 2];
  }

  // 2. تصحيح الأخطاء Reed-Solomon (كتلة واحدة للإصدارات 1..5 مستوى L)
  const ecBytes = rsRemainder(dataBytes, ecCodewords);
  const allBytes = new Uint8Array(dataCodewords + ecCodewords);
  allBytes.set(dataBytes, 0);
  allBytes.set(ecBytes, dataCodewords);

  // 3. تهيئة المصفوفة والوظائف الثابتة
  const modules: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  // أنماط التحديد الثلاثة (Finder Patterns + Separators)
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inOuter &&
          (dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // أنماط المحاذاة (Alignment Patterns)
  for (const rCenter of alignCenters) {
    for (const cCenter of alignCenters) {
      if (isFunction[rCenter][cCenter]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(rCenter + dr, cCenter + dc, dist !== 1);
        }
      }
    }
  }

  // خطوط التوقيت (Timing Patterns)
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // النقطة السوداء الثابتة + حجز مناطق معلومات التنسيق
  setFunc(size - 8, 8, true);
  for (let i = 0; i < 9; i++) {
    if (!isFunction[8][i]) setFunc(8, i, false);
    if (!isFunction[i][8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    if (!isFunction[8][size - 1 - i]) setFunc(8, size - 1 - i, false);
    if (!isFunction[size - 1 - i][8]) setFunc(size - 1 - i, 8, false);
  }

  // 4. توزيع البتات على المصفوفة (تعرّج من اليمين لليسار) مع القناع 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  const totalBits = allBytes.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunction[r][c]) continue;
        let bit = false;
        if (bitIdx < totalBits) {
          bit = ((allBytes[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        // قناع 0: قلب البت عندما يكون (r + c) زوجياً
        modules[r][c] = (r + c) % 2 === 0 ? !bit : bit;
      }
    }
  }

  // 5. كتابة بتات التنسيق (EC Level L = 0b01, Mask = 0)
  const fmt = computeFormatBits(0b01, 0);
  for (let i = 0; i <= 5; i++) modules[8][i] = ((fmt >>> (14 - i)) & 1) === 1;
  modules[8][7] = ((fmt >>> 8) & 1) === 1;
  modules[8][8] = ((fmt >>> 7) & 1) === 1;
  modules[7][8] = ((fmt >>> 6) & 1) === 1;
  for (let i = 9; i < 15; i++) modules[14 - i][8] = ((fmt >>> (14 - i)) & 1) === 1;

  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = ((fmt >>> i) & 1) === 1;
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = ((fmt >>> i) & 1) === 1;

  return modules;
}

export const OFFICIAL_PORTAL_URL = 'https://sanabel-prescolair-app.vercel.app';

/**
 * توليد عنصر SVG عالي التباين (أسود نقي على أبيض مع هامش أمان قياسي 4 وحدات ISO/IEC 18004).
 */
export function renderQrCodeSvg(text: string, sizePx = 68, fgColor = '#000000'): string {
  const matrix = buildQrMatrix(text.trim());
  if (!matrix) return '';
  const n = matrix.length;
  const quiet = 4;
  const viewSize = n + quiet * 2;
  const paths: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        paths.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges" style="display:block;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;"><rect width="${viewSize}" height="${viewSize}" fill="#ffffff"/><path d="${paths.join('')}" fill="${fgColor}"/></svg>`;
}

/**
 * توليد صورة PNG حادة بالبكسل الصحيح (Data URL) لضمان مسح فوري 100% بكاميرا الهاتف داخل ملفات PDF (html2canvas).
 */
export function renderQrCodeImgHtml(text: string, sizePx = 68): string {
  const matrix = buildQrMatrix(text.trim());
  if (!matrix) return '';
  if (typeof document === 'undefined') {
    return renderQrCodeSvg(text, sizePx, '#000000');
  }
  const n = matrix.length;
  const quiet = 4;
  const total = n + quiet * 2;
  const scale = 6;
  const canvas = document.createElement('canvas');
  canvas.width = total * scale;
  canvas.height = total * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return renderQrCodeSvg(text, sizePx, '#000000');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }
  const dataUrl = canvas.toDataURL('image/png');
  return `<img src="${dataUrl}" alt="QR ${OFFICIAL_PORTAL_URL}" width="${sizePx}" height="${sizePx}" style="width:${sizePx}px;height:${sizePx}px;display:block;image-rendering:pixelated;background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;" />`;
}
