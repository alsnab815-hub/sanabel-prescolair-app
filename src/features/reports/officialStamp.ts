import type { InstitutionSettingsDto } from '../../domain/officialTypes';

const STAMP_AR_TEXT = 'مؤسسة السنابل للتربية والتعليم الأولي';
const STAMP_FR_TEXT = 'Institution Al-Sanabel – École Préscolaire Privée';

let stampSeq = 0;

function escAttr(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveOfficialLogoSrc(inst?: InstitutionSettingsDto | null): string {
  if (inst?.logoDataUrl) return inst.logoDataUrl;
  if (inst?.logoUrl) return inst.logoUrl;
  return '/sanabel-mark.svg';
}

/**
 * تحويل الشعار الرسمي للمؤسسة إلى نسخة عالية التباين بالأبيض والأسود (PNG)
 * لضمان ظهوره بالأبيض والأسود بدقة عالية داخل ملفات PDF (html2canvas / jsPDF) على جميع المتصفحات.
 */
export async function toMonochromeLogoDataUrl(src: string): Promise<string> {
  if (typeof document === 'undefined' || !src) return src;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('logo load failed'));
      el.src = src;
    });
    const size = 240;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return src;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);

    const scale = Math.min((size - 12) / img.width, (size - 12) / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);

    const imageData = ctx.getImageData(0, 0, size, size);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // تباين واضح يحافظ على تفاصيل الشعار بالأبيض والأسود النقيين
      const contrasted = Math.max(0, Math.min(255, (lum - 128) * 1.45 + 128));
      d[i] = contrasted;
      d[i + 1] = contrasted;
      d[i + 2] = contrasted;
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return src;
  }
}

/**
 * توليد الخاتم الرسمي الدائري الموحد لمؤسسة السنابل باللونين الأسود والأبيض (SVG + الشعار الرسمي في الوسط).
 * - دائرة خارجية كبيرة مزدوجة.
 * - دائرة داخلية صغيرة في الوسط تحتوي الشعار الأصلي للمؤسسة بالأبيض والأسود.
 * - النص العربي والفرنسي منحنيان بوضوح وتوازن بين الدائرتين.
 */
export function renderOfficialStampHtml(
  inst?: InstitutionSettingsDto | null,
  options: {
    size?: number;
    logoSrcOverride?: string;
    caption?: string;
  } = {}
): string {
  const size = options.size ?? 124;
  const uid = `snbl_stamp_${++stampSeq}`;
  const logoSrc = options.logoSrcOverride || resolveOfficialLogoSrc(inst);
  const innerDiameter = Math.round(size * 0.49);

  return `<div style="display:inline-flex;flex-direction:column;align-items:center;justify-content:center;user-select:none;">
    <div style="position:relative;width:${size}px;height:${size}px;display:inline-block;background:#FFFFFF;border-radius:50%;">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="${size}" height="${size}" style="display:block;width:${size}px;height:${size}px;">
        <defs>
          <!-- القوس العلوي للنص العربي -->
          <path id="${uid}_ar" d="M 31,120 A 89,89 0 0,1 209,120" fill="none" />
          <!-- القوس السفلي للنص الفرنسي (من اليسار إلى اليمين حتى يُقرأ بشكل معتدل) -->
          <path id="${uid}_fr" d="M 27,125 A 93,93 0 0,0 213,125" fill="none" />
        </defs>

        <!-- الدائرة الخارجية الكبيرة (إطار مزدوج أسود رسمي) -->
        <circle cx="120" cy="120" r="115" fill="#FFFFFF" stroke="#000000" stroke-width="3.2" />
        <circle cx="120" cy="120" r="109.5" fill="none" stroke="#000000" stroke-width="1.1" />

        <!-- الدائرة الداخلية الصغيرة في الوسط -->
        <circle cx="120" cy="120" r="67" fill="#FFFFFF" stroke="#000000" stroke-width="2.2" />
        <circle cx="120" cy="120" r="62.5" fill="none" stroke="#000000" stroke-width="0.9" />

        <!-- نجمتان فاصلتان بين النص العربي والفرنسي -->
        <text x="27" y="124" text-anchor="middle" fill="#000000" font-size="11" font-family="Arial, sans-serif">★</text>
        <text x="213" y="124" text-anchor="middle" fill="#000000" font-size="11" font-family="Arial, sans-serif">★</text>

        <!-- النص العربي المنحني بين الدائرتين -->
        <text fill="#000000" font-family="'Noto Sans Arabic','Cairo',Tahoma,Arial,sans-serif" font-size="13.2" font-weight="800" direction="rtl" unicode-bidi="embed">
          <textPath href="#${uid}_ar" startOffset="50%" text-anchor="middle">${STAMP_AR_TEXT}</textPath>
        </text>

        <!-- النص الفرنسي المنحني بين الدائرتين -->
        <text fill="#000000" font-family="'Inter',Arial,Helvetica,sans-serif" font-size="9.2" font-weight="700" letter-spacing="0.15">
          <textPath href="#${uid}_fr" startOffset="50%" text-anchor="middle">${STAMP_FR_TEXT}</textPath>
        </text>
      </svg>

      <!-- الشعار الرسمي للمؤسسة داخل الدائرة الصغيرة باللونين الأسود والأبيض -->
      <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:${innerDiameter}px;height:${innerDiameter}px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#FFFFFF;padding:3px;box-sizing:border-box;">
        <img
          src="${escAttr(logoSrc)}"
          alt="${STAMP_AR_TEXT}"
          crossorigin="anonymous"
          style="width:100%;height:100%;object-fit:contain;filter:grayscale(100%) contrast(1.45);display:block;"
        />
      </div>
    </div>
    ${
      options.caption
        ? `<div style="margin-top:3px;font-size:7.5pt;font-weight:700;color:#111827;text-align:center;">${escAttr(options.caption)}</div>`
        : ''
    }
  </div>`;
}
