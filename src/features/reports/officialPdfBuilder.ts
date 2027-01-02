import {
  SPECIALTIES,
  type AdminAnalyticsResponse,
  type ChildCertificateDto,
  type GeneratedCredentialDto,
  type InstitutionSettingsDto,
  type LessonPlanDto,
  type ParentPortalResponse,
  type TeacherGeneratedCredentialDto,
} from '../../domain/officialTypes';
import {
  getLocalizedStatusMeta,
  getSpecialtyLocale,
  pickDomainTitle,
  pickSkillTitle,
} from '../../domain/specialtyLocale';
import {
  renderOfficialStampHtml,
  resolveOfficialLogoSrc,
  toMonochromeLogoDataUrl,
} from './officialStamp';
import { renderEightDomainRadarSvgHtml } from './pedagogicalRadarSvg';
import { OFFICIAL_PORTAL_URL, renderQrCodeImgHtml } from './qrSvgGenerator';

/**
 * إعدادات html2canvas آمنة تزيل أوراق أنماط Tailwind v4 (oklch/color-mix) من نسخة الالتقاط فقط
 * لضمان نجاح توليد وتنزيل جميع ملفات PDF بسلاسة على جميع المتصفحات والهواتف.
 */
function safeCanvasOpts(backgroundColor = '#ffffff') {
  return {
    scale: 3,
    useCORS: true,
    backgroundColor,
    logging: false,
    onclone: (clonedDoc: Document) => {
      // إزالة أوراق أنماط Tailwind v4 فقط (oklch/color-mix) مع الإبقاء على خطوط Google Fonts العربية
      clonedDoc.querySelectorAll('style').forEach((node) => node.remove());
      clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach((node) => {
        const href = node.getAttribute('href') || '';
        if (!href.includes('fonts.googleapis.com')) {
          node.remove();
        }
      });
      const crispStyle = clonedDoc.createElement('style');
      crispStyle.textContent = `
        * {
          box-sizing: border-box;
          -webkit-font-smoothing: antialiased;
          text-rendering: geometricPrecision;
          letter-spacing: 0 !important;
          font-variant-ligatures: normal;
        }
        body {
          margin: 0;
          font-family: "Cairo", "Noto Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif;
          color: #111827;
        }
      `;
      clonedDoc.head.appendChild(crispStyle);
    },
  };
}

/**
 * تنزيل ملف PDF بشكل موثوق وسريع على الحاسوب والهاتف (Chrome / Safari / Edge / Firefox)
 * مع تأخير تحرير رابط Blob حتى يكتمل التنزيل تماماً.
 */
function savePdfReliable(
  pdf: { output: (type: 'blob') => Blob; save: (name: string) => void },
  filename: string
): void {
  const safeName = filename.replace(/[<>:"/\\|?*]+/g, '_');
  try {
    const blob = pdf.output('blob');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 15_000);
  } catch {
    pdf.save(safeName);
  }
}

function esc(str: string | null | undefined): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function defaultLogoSvg(size = 58): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" style="border-radius:10px;display:block;">
    <rect width="64" height="64" rx="14" fill="#7A1C32"/>
    <rect x="4" y="4" width="56" height="56" rx="11" stroke="#BAE6FD" stroke-width="1.5" fill="none"/>
    <path d="M32 50V18" stroke="#E0F2FE" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M32 15.5C29.4 19 29.4 23 32 26.5C34.6 23 34.6 19 32 15.5Z" fill="#E0F2FE"/>
    <path d="M31 28C26.4 27.5 23.4 24.4 22.4 20.8C26.1 21.1 29.2 23.9 31 28Z" fill="#7DD3FC"/>
    <path d="M33 28C37.6 27.5 40.6 24.4 41.6 20.8C37.9 21.1 34.8 23.9 33 28Z" fill="#7DD3FC"/>
    <path d="M31 36C25.9 35.4 22.7 32 21.5 28C25.6 28.4 29 31.4 31 36Z" fill="#E0F2FE"/>
    <path d="M33 36C38.1 35.4 41.3 32 42.5 28C38.4 28.4 35 31.4 33 36Z" fill="#E0F2FE"/>
    <path d="M31 44C26.4 43.4 23.7 40.4 22.7 37C26.2 37.3 29.3 40 31 44Z" fill="#7DD3FC"/>
    <path d="M33 44C37.6 43.4 40.3 40.4 41.3 37C37.8 37.3 34.7 40 33 44Z" fill="#7DD3FC"/>
  </svg>`;
}

function renderLogoHtml(inst: InstitutionSettingsDto, size = 58): string {
  const src = inst.logoDataUrl || inst.logoUrl || '';
  if (src) {
    return `<img src="${esc(src)}" alt="${esc(inst.nameAr)}" crossorigin="anonymous" style="width:${size}px;height:${size}px;object-fit:contain;border-radius:10px;border:1px solid #BAE6FD;background:#fff;padding:2px;display:block;" />`;
  }
  return defaultLogoSvg(size);
}

function openPrintHtml(html: string): boolean {
  const win = window.open('', '_blank', 'width=980,height=780');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  window.setTimeout(() => {
    try {
      win.print();
    } catch {
      // ignore
    }
  }, 450);
  return true;
}

/**
 * بناء كتل استمارة تقييم مكتسبات الطفل (لطفل واحد فقط بدقة وعزل تام).
 * يُستخدم لكلٍّ من التنزيل المباشر بصيغة PDF والطباعة A4.
 */
function buildOfficialChildReportBlocks(
  report: ParentPortalResponse,
  monoLogoSrc?: string
): {
  safeFileName: string;
  footerText: string;
  blocks: string[];
} | null {
  const child = report.selectedChild;
  if (!child) return null;
  const inst = report.institution;
  const period = report.periods.find((p) => p.id === report.selectedPeriodId);
  const sum = report.generalSummary;
  const footerText = `${inst.nameAr} — ${inst.nameFr}`.replace(/"/g, "'");
  const safeChildSlug = child.fullName
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .replace(/^_+|_+$/g, '') || 'Enfant';
  const safeFileName = `Fiche_Evaluation_Acquis_${safeChildSlug}`;

  // أحدث تاريخ تقييم وتاريخ المصادقة الإدارية (مع التحقق من وجود مصادقة رسمية)
  const evaluatedSections = report.sections.filter((s) => s.evaluated || s.domains.length > 0);
  const latestUpdatedMs = evaluatedSections.reduce((max, s) => {
    const t = s.updatedAt ? new Date(s.updatedAt).getTime() : 0;
    return Number.isFinite(t) && t > max ? t : max;
  }, 0);
  const evaluationDateLabel = latestUpdatedMs
    ? new Date(latestUpdatedMs).toLocaleDateString('fr-FR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      })
    : new Date().toLocaleDateString('fr-FR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });

  const validatedSections = evaluatedSections.filter((s) =>
    ['validated', 'sent_to_parent', 'viewed_by_parent'].includes(s.validationStatus || '')
  );
  const isAdminValidated = validatedSections.length > 0;
  const latestValidatedMs = validatedSections.reduce((max, s) => {
    const t = s.validatedAt ? new Date(s.validatedAt).getTime() : 0;
    return Number.isFinite(t) && t > max ? t : max;
  }, 0);
  const validatedDateLabel = latestValidatedMs
    ? new Date(latestValidatedMs).toLocaleDateString('fr-FR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      })
    : evaluationDateLabel;

  // أسماء المربيات والأساتذة المعنيين بهذا الطفل في هذه الفترة
  const teacherNamesSet = new Map<string, Set<string>>();
  for (const c of report.contributors || []) {
    if (!c.teacherName) continue;
    if (!teacherNamesSet.has(c.teacherName)) teacherNamesSet.set(c.teacherName, new Set());
    teacherNamesSet.get(c.teacherName)!.add(c.specialty);
  }
  for (const s of evaluatedSections) {
    if (!s.teacherName) continue;
    if (!teacherNamesSet.has(s.teacherName)) teacherNamesSet.set(s.teacherName, new Set());
    teacherNamesSet.get(s.teacherName)!.add(s.specialty);
  }
  const teachersDisplay =
    teacherNamesSet.size > 0
      ? Array.from(teacherNamesSet.entries())
          .map(([name, specs]) => `${name} (${Array.from(specs).join(' / ')})`)
          .join(' • ')
      : '—';

  const statusPill = (
    specialty: 'Arabe' | 'Français' | 'Anglais' | 'Coran',
    scaleType: 'skill_3' | 'value_2' | 'quran_3' | 'domain_4',
    status: 'acquired' | 'in_progress' | 'not_acquired' | 'not_evaluated'
  ) => {
    const meta = getLocalizedStatusMeta(specialty, scaleType, status);
    const colors =
      status === 'acquired'
        ? { bg: '#dcfce7', fg: '#15803d', bd: '#86efac' }
        : status === 'in_progress'
          ? { bg: '#ffedd5', fg: '#c2410c', bd: '#fdba74' }
          : status === 'not_evaluated'
            ? { bg: '#f1f5f9', fg: '#475569', bd: '#cbd5e1' }
            : { bg: '#fee2e2', fg: '#b91c1c', bd: '#fca5a5' };
    return `<span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;font-weight:700;font-size:8.6pt;background:${colors.bg};color:${colors.fg};border:1px solid ${colors.bd};white-space:nowrap;">
      <span style="width:7px;height:7px;border-radius:50%;background:${meta.dotColor};display:inline-block;"></span>
      ${esc(meta.label)}
    </span>`;
  };

  // تجميع نقاط القوة (المهارات المكتسبة) والمهارات التي تحتاج إلى مزيد من التطوير
  const acquiredHighlights: string[] = [];
  const developmentSkills: Array<{ title: string; domain: string; status: string }> = [];
  for (const sp of SPECIALTIES) {
    const sec = report.sections.find((s) => s.specialty === sp.code);
    if (!sec) continue;
    for (const dom of sec.domains) {
      const domLabel = pickDomainTitle(sp.code, dom.titleAr, dom.titleFr);
      for (const sub of dom.subdomains) {
        for (const sk of sub.skills) {
          const skLabel = pickSkillTitle(sp.code, sk.titleAr, sk.titleFr);
          if (sk.status === 'acquired' && acquiredHighlights.length < 10) {
            acquiredHighlights.push(skLabel);
          } else if (
            (sk.status === 'in_progress' || sk.status === 'not_acquired') &&
            developmentSkills.length < 10
          ) {
            developmentSkills.push({
              title: skLabel,
              domain: domLabel,
              status: sk.status,
            });
          }
        }
      }
    }
  }

  const blocks: string[] = [];

  // الكتلة 1: رأس الوثيقة الرسمي + بطاقة معلومات الطفل كاملة
  blocks.push(`
    <div dir="rtl" style="border-bottom:3px solid #7A1C32;padding-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:14px;">
      <div style="display:flex;align-items:center;gap:12px;">
        ${renderLogoHtml(inst, 60)}
        <div>
          <div style="font-weight:800;font-size:13pt;color:#5C1224;">${esc(inst.nameAr)}</div>
          <div dir="ltr" style="font-weight:700;font-size:9.3pt;color:#0369A1;text-align:right;">${esc(inst.nameFr)}</div>
          ${inst.address ? `<div style="font-size:8.2pt;color:#475569;margin-top:2px;">العنوان: ${esc(inst.address)}</div>` : ''}
        </div>
      </div>
      <div dir="ltr" style="text-align:left;background:#F0F9FF;border:1px solid #BAE6FD;border-radius:10px;padding:7px 12px;">
        <div style="font-size:7.8pt;color:#475569;">Année scolaire</div>
        <div style="font-weight:800;font-size:10.4pt;color:#5C1224;">${esc(report.activeSchoolYear.label)}</div>
        ${period ? `<div style="font-size:8.3pt;color:#0369A1;font-weight:700;margin-top:2px;">${esc(period.nameFr)}</div>` : ''}
      </div>
    </div>

    <div style="text-align:center;margin:12px 0;padding:8px 12px;background:#FDF2F4;border:1px solid #F8DCE2;border-radius:10px;">
      <div style="font-weight:800;font-size:12.5pt;color:#5C1224;">استمارة تقييم مكتسبات الطفل</div>
      <div dir="ltr" style="font-weight:700;font-size:10.2pt;letter-spacing:0.3px;color:#7A1C32;margin-top:2px;">Fiche d'évaluation des acquis de l'enfant</div>
    </div>

    <table dir="ltr" style="width:100%;border-collapse:collapse;border:1px solid #BAE6FD;font-size:9pt;text-align:left;">
      <tr>
        <td style="padding:7px 10px;background:#F0F9FF;font-weight:700;color:#075985;width:24%;border:1px solid #BAE6FD;">Nom et prénom :</td>
        <td style="padding:7px 10px;font-weight:800;color:#5C1224;width:28%;border:1px solid #BAE6FD;"><span dir="auto">${esc(child.fullName)}</span></td>
        <td style="padding:7px 10px;background:#F0F9FF;font-weight:700;color:#075985;width:20%;border:1px solid #BAE6FD;">Niveau / Classe :</td>
        <td style="padding:7px 10px;font-weight:700;width:28%;border:1px solid #BAE6FD;">${esc(child.levelNameFr)} — <strong>${esc(child.classCode)}</strong></td>
      </tr>
      <tr>
        <td style="padding:7px 10px;background:#F0F9FF;font-weight:700;color:#075985;border:1px solid #BAE6FD;">Période scolaire :</td>
        <td style="padding:7px 10px;font-weight:700;border:1px solid #BAE6FD;"><span dir="auto">${esc(period?.nameAr || period?.nameFr || '')}</span></td>
        <td style="padding:7px 10px;background:#F0F9FF;font-weight:700;color:#075985;border:1px solid #BAE6FD;">Date d'évaluation :</td>
        <td style="padding:7px 10px;font-weight:700;border:1px solid #BAE6FD;">${esc(evaluationDateLabel)}</td>
      </tr>
      ${
        child.massarCode || child.birthDate
          ? `<tr>
              <td style="padding:7px 10px;background:#F0F9FF;font-weight:700;color:#075985;border:1px solid #BAE6FD;">Code Massar :</td>
              <td style="padding:7px 10px;font-weight:800;color:#5C1224;font-family:monospace;border:1px solid #BAE6FD;">${esc(child.massarCode || '—')}</td>
              <td style="padding:7px 10px;background:#F0F9FF;font-weight:700;color:#075985;border:1px solid #BAE6FD;">Date de naissance :</td>
              <td style="padding:7px 10px;font-weight:700;border:1px solid #BAE6FD;">${esc(child.birthDate || '—')}${child.birthPlace ? ` (${esc(child.birthPlace)})` : ''}</td>
            </tr>`
          : ''
      }
      <tr>
        <td style="padding:7px 10px;background:#F0F9FF;font-weight:700;color:#075985;border:1px solid #BAE6FD;">Éducatrices / Enseignants :</td>
        <td colspan="3" style="padding:7px 10px;font-weight:600;color:#1e293b;border:1px solid #BAE6FD;"><span dir="auto">${esc(teachersDisplay)}</span></td>
      </tr>
    </table>
  `);

  // الكتلة 2: الملخص العام + نقاط القوة + المهارات التي تحتاج إلى مزيد من التطوير
  if (sum?.hasAnyEvaluation) {
    const progressPct = Math.max(0, Math.min(100, sum.overallProgressPercent || 0));
    const strengthsListHtml =
      sum.progressingDomains.length > 0
        ? `<ul style="margin:4px 0 0;padding-right:16px;font-size:8.3pt;color:#14532d;line-height:1.55;">
            ${sum.progressingDomains
              .map(
                (d) =>
                  `<li><strong>${esc(d.titleAr)}</strong> (${d.acquiredCount}/${d.evaluatedCount} مكتسب — ${d.progressPercent}%)</li>`
              )
              .join('')}
          </ul>`
        : acquiredHighlights.length > 0
          ? `<div style="margin-top:4px;font-size:8.3pt;color:#14532d;line-height:1.55;">${esc(acquiredHighlights.slice(0, 5).join(' • '))}</div>`
          : `<div style="margin-top:4px;font-size:8.2pt;color:#475569;">يواصل الطفل بناء مكتسباته الأساسية بتشجيع ومواكبة مستمرة.</div>`;

    const needsListHtml =
      developmentSkills.length > 0
        ? `<ul style="margin:4px 0 0;padding-right:16px;font-size:8.3pt;color:#7c2d12;line-height:1.55;">
            ${developmentSkills
              .slice(0, 6)
              .map(
                (sk) =>
                  `<li><strong>${esc(sk.title)}</strong> <span style="color:#64748b;">(${esc(sk.domain)})</span></li>`
              )
              .join('')}
          </ul>`
        : sum.domainsNeedingSupport.length > 0
          ? `<ul style="margin:4px 0 0;padding-right:16px;font-size:8.3pt;color:#7c2d12;line-height:1.55;">
              ${sum.domainsNeedingSupport.map((d) => `<li>${esc(d.titleAr)}</li>`).join('')}
            </ul>`
          : `<div style="margin-top:4px;font-size:8.2pt;color:#15803d;font-weight:600;">مكتسبات ممتازة في جميع المهارات المقوَّمة لهذه الفترة.</div>`;

    blocks.push(`
      <section dir="rtl" class="avoid-break" style="margin-top:12px;border:1px solid #BAE6FD;background:#F0F9FF;border-radius:10px;padding:10px 12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
          <div style="font-weight:800;font-size:10pt;color:#5C1224;">ملخص مكتسبات الطفل — Synthèse des acquis de l'enfant</div>
          ${sum.totalEvaluatedSkills > 0 ? `<span style="background:#7A1C32;color:#ffffff;padding:2px 10px;border-radius:999px;font-size:8.4pt;font-weight:800;">نسبة التقدم العام: ${progressPct}%</span>` : ''}
        </div>
        ${
          sum.totalEvaluatedSkills > 0
            ? `<div style="height:8px;width:100%;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-bottom:8px;">
                <div style="height:100%;width:${progressPct}%;background:linear-gradient(90deg,#7A1C32,#0284C7);border-radius:999px;"></div>
              </div>`
            : ''
        }
        <div style="display:flex;flex-wrap:wrap;gap:8px;font-size:8.4pt;margin-bottom:8px;">
          <span style="background:#dcfce7;color:#15803d;border:1px solid #86efac;padding:2px 9px;border-radius:999px;font-weight:700;">مكتسب / Acquis: ${sum.acquiredCount}</span>
          <span style="background:#ffedd5;color:#c2410c;border:1px solid #fdba74;padding:2px 9px;border-radius:999px;font-weight:700;">في طور الاكتساب / En cours: ${sum.inProgressCount}</span>
          <span style="background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;padding:2px 9px;border-radius:999px;font-weight:700;">غير مكتسب / Non acquis: ${sum.notAcquiredCount}</span>
          ${sum.quranSummary.evaluatedCount > 0 ? `<span style="background:#ffffff;color:#5C1224;border:1px solid #F8DCE2;padding:2px 9px;border-radius:999px;font-weight:700;">القرآن الكريم: ${sum.quranSummary.memorizedCount} / ${sum.quranSummary.evaluatedCount} سورة متقنة</span>` : ''}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:8px 10px;">
            <div style="font-weight:800;font-size:8.8pt;color:#15803d;">نقاط القوة — Points forts</div>
            ${strengthsListHtml}
          </div>
          <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:8px 10px;">
            <div style="font-weight:800;font-size:8.8pt;color:#c2410c;">مهارات تحتاج إلى تطوير — À renforcer</div>
            ${needsListHtml}
          </div>
        </div>
      </section>
    `);
  }

  // الكتلة 2أ: سجل غياب الطفل المرتبط تلقائياً
  const abs = report.absenceSummary;
  if (abs) {
    const weeksChips =
      abs.weeklyBreakdown.length > 0
        ? abs.weeklyBreakdown
            .slice(0, 10)
            .map(
              (w) =>
                `<span style="display:inline-block;margin:2px 3px;padding:3px 7px;border:1px solid #E4D4B7;border-radius:6px;background:#FAF6EE;font-size:7.6pt;color:#5C1224;"><strong>${esc(w.weekKey)}</strong>: ${w.days} يوم (${w.dates.map((d) => esc(d.date)).join('، ')})</span>`
            )
            .join('')
        : '<div style="font-size:8pt;color:#065F46;font-weight:700;">لم يُسجّل أي غياب لهذا الطفل — مواظبة ممتازة (Aucune absence enregistrée).</div>';

    blocks.push(`
      <section dir="rtl" class="avoid-break" style="margin-top:10px;border:1px solid #E4D4B7;border-radius:10px;padding:9px 12px;background:#FFFDF9;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E4D4B7;padding-bottom:5px;margin-bottom:6px;">
          <div>
            <div style="font-weight:800;font-size:9.2pt;color:#5C1224;">سجل غياب الطفل — Suivi des absences</div>
          </div>
          <div style="display:flex;gap:8px;font-size:8pt;font-weight:800;color:#7A1C32;">
            <span>المجموع: ${abs.totalDays} يوم</span>
            <span>•</span>
            <span>${abs.weeksCount} أسابيع</span>
            <span>•</span>
            <span>${abs.totalSessions} حصة</span>
          </div>
        </div>
        <div>${weeksChips}</div>
      </section>
    `);
  }

  // الكتلة 2ب: رادار المجالات الثمانية + مؤشر جاهزية GS للابتدائي + خطة الدعم المنزلية (عند توفرها)
  const insights = report.pedagogicalInsights;
  if (insights) {
    const hasRadar = insights.radarAxes.some((a) => a.percent !== null);
    if (hasRadar) {
      const radarSvg = renderEightDomainRadarSvgHtml(insights.radarAxes, 240);
      const gsHtml = insights.gsReadiness
        ? `<div style="border:1px solid #BAE6FD;background:#F0F9FF;border-radius:10px;padding:9px 11px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;border-bottom:1px solid #BAE6FD;padding-bottom:5px;margin-bottom:6px;">
              <div>
                <div style="font-weight:800;font-size:9pt;color:#5C1224;">جاهزية الانتقال إلى الابتدائي (GS)</div>
                <div dir="ltr" style="font-size:7.6pt;color:#0369A1;font-weight:700;text-align:right;">Bilan de maturité GS</div>
              </div>
              <span style="background:#7A1C32;color:#fff;padding:2px 9px;border-radius:999px;font-weight:800;font-size:9pt;">${insights.gsReadiness.overallPercent}%</span>
            </div>
            <div style="font-size:8pt;font-weight:700;color:#5C1224;margin-bottom:4px;">${esc(insights.gsReadiness.levelLabelAr)}</div>
            <div style="font-size:7.7pt;color:#334155;line-height:1.45;margin-bottom:6px;">${esc(insights.gsReadiness.summaryAr)}</div>
            ${insights.gsReadiness.pillars
              .map(
                (p) => `<div style="display:flex;justify-content:space-between;font-size:7.8pt;margin-top:3px;">
                  <span>${esc(p.labelAr)}</span>
                  <strong>${p.percent !== null ? `${p.percent}%` : '—'}</strong>
                </div>`
              )
              .join('')}
          </div>`
        : `<div style="border:1px solid #e2e8f0;background:#F8FAFC;border-radius:10px;padding:9px 11px;">
            <div style="font-weight:800;font-size:9pt;color:#5C1224;margin-bottom:6px;">ملخص نسب المجالات التربوية الثمانية</div>
            ${insights.radarAxes
              .map(
                (ax) => `<div style="display:flex;justify-content:space-between;font-size:7.8pt;padding:2px 0;border-bottom:1px dashed #e2e8f0;">
                  <span>${ax.domainIndex}. ${esc(ax.shortLabelAr)}</span>
                  <strong>${ax.percent !== null ? `${ax.percent}%` : '—'}</strong>
                </div>`
              )
              .join('')}
          </div>`;

      blocks.push(`
        <section dir="rtl" class="avoid-break" style="margin-top:12px;border:1px solid #BAE6FD;border-radius:10px;padding:10px 12px;background:#ffffff;">
          <div style="font-weight:800;font-size:9.6pt;color:#5C1224;margin-bottom:8px;">
            مؤشر التوازن التربوي للطفل — Profil des 8 domaines pédagogiques
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:center;">
            <div style="text-align:center;">${radarSvg}</div>
            <div>${gsHtml}</div>
          </div>
        </section>
      `);
    }

    if (insights.supportPlan.length > 0) {
      blocks.push(`
        <section dir="rtl" class="avoid-break" style="margin-top:12px;border:1px solid #FDBA74;background:#FFF7ED;border-radius:10px;padding:10px 12px;">
          <div style="font-weight:800;font-size:9.6pt;color:#9A3412;margin-bottom:6px;">
            خطة الدعم الفردية المنزلية (لمدة أسبوعين) — Plan d'accompagnement personnalisé
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            ${insights.supportPlan
              .map(
                (sp) => `<div style="background:#ffffff;border:1px solid #FED7AA;border-radius:8px;padding:7px 9px;font-size:8pt;">
                  <div style="display:flex;justify-content:space-between;gap:4px;font-weight:800;color:#5C1224;">
                    <span>${esc(sp.activityTitleAr)}</span>
                    <span style="color:#C2410C;font-size:7.3pt;">${esc(sp.frequencyAr)}</span>
                  </div>
                  <div style="color:#334155;margin-top:3px;line-height:1.45;">${esc(sp.homeTipAr)}</div>
                </div>`
              )
              .join('')}
          </div>
        </section>
      `);
    }
  }

  // الكتل 3..N: كل مجال داخل كل تخصص في كتلة مستقلة لضمان توزيع نظيف ومريح على الصفحات
  for (const sp of SPECIALTIES) {
    const sec = report.sections.find((s) => s.specialty === sp.code);
    if (!sec || sec.domains.length === 0) continue;

    const loc = getSpecialtyLocale(sp.code);
    const isLtr = loc.dir === 'ltr';
    const align = isLtr ? 'left' : 'right';
    const borderSide = isLtr ? 'border-left:3px solid #0284C7;' : 'border-right:3px solid #0284C7;';
    const isPureEnglish = sp.code === 'Anglais';
    const teacherBadge = sec.teacherName
      ? `<span style="font-size:8.4pt;background:rgba(255,255,255,0.18);padding:2px 9px;border-radius:999px;">${esc(loc.teacherLabel)}: ${esc(sec.teacherName)}</span>`
      : '';

    sec.domains.forEach((dom, domIdx) => {
      const domTitle = pickDomainTitle(sp.code, dom.titleAr, dom.titleFr);
      const subsHtml = dom.subdomains
        .map((sub) => {
          const subTitle = pickDomainTitle(sp.code, sub.titleAr, sub.titleFr);
          const rowsHtml = sub.skills
            .map((sk) => {
              const skTitle = pickSkillTitle(sp.code, sk.titleAr, sk.titleFr);
              const showDesc = !isPureEnglish && sk.descriptionAr;
              const showTip = !isPureEnglish && sk.status !== 'acquired' && sk.supportTipAr;
              return `<tr>
                <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top;text-align:${align};">
                  <div style="font-weight:700;color:#0f172a;font-size:9.1pt;line-height:1.4;">${esc(skTitle)}</div>
                  ${showDesc ? `<div style="font-size:8pt;color:#475569;margin-top:2px;">${esc(sk.descriptionAr)}</div>` : ''}
                  ${showTip ? `<div style="font-size:8pt;color:#7A1C32;margin-top:2px;">${esc(loc.supportTipPrefix)} ${esc(sk.supportTipAr)}</div>` : ''}
                </td>
                <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center;vertical-align:top;width:152px;">
                  ${statusPill(sp.code, dom.scaleType, sk.status)}
                </td>
              </tr>`;
            })
            .join('');

          return `<div style="margin-top:7px;">
            <div style="background:#F0F9FF;${borderSide}padding:5px 9px;font-weight:700;font-size:9pt;color:#075985;text-align:${align};">
              ${esc(subTitle)}
              ${!isPureEnglish && sub.descriptionAr ? `<div style="font-weight:400;font-size:7.9pt;color:#475569;margin-top:1px;">${esc(sub.descriptionAr)}</div>` : ''}
            </div>
            <table dir="${loc.dir}" style="width:100%;border-collapse:collapse;margin-top:2px;">
              <thead>
                <tr style="background:#f8fafc;border-bottom:1.5px solid #cbd5e1;">
                  <th style="padding:5px 8px;text-align:${align};font-size:8.2pt;color:#334155;">${esc(loc.skillColHeader)}</th>
                  <th style="padding:5px 8px;text-align:center;font-size:8.2pt;color:#334155;width:152px;">${esc(loc.resultColHeader)}</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>`;
        })
        .join('');

      const s = dom.summary;
      const summaryLine = loc.formatDomainSummaryCounts(
        s.acquiredCount,
        s.inProgressCount,
        s.notAcquiredCount,
        s.progressPercent
      );
      const supportList = s.skillsNeedingSupport.length
        ? `<div style="margin-top:4px;font-size:8.1pt;color:#334155;"><strong>${esc(loc.supportSkillsTitle)}</strong> ${esc(s.skillsNeedingSupport.map((x) => x.titleAr).join('، '))}</div>`
        : '';

      const sectionHeader =
        domIdx === 0
          ? `<div dir="${loc.dir}" style="background:#7A1C32;color:#ffffff;padding:7px 12px;border-radius:8px;display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span style="font-weight:800;font-size:10.3pt;">${esc(loc.sectionTitle)}</span>
              ${teacherBadge}
            </div>`
          : '';

      blocks.push(`
        <section dir="${loc.dir}" style="margin-top:${domIdx === 0 ? '14px' : '10px'};">
          ${sectionHeader}
          <div style="border:1px solid #BAE6FD;border-radius:10px;overflow:hidden;text-align:${align};">
            <div style="background:#FDF2F4;border-bottom:1px solid #F8DCE2;padding:7px 11px;">
              <div style="font-weight:800;font-size:10pt;color:#5C1224;">${esc(domTitle)}</div>
            </div>
            <div style="padding:6px 10px 10px 10px;">
              ${subsHtml}
              <div class="avoid-break" style="margin-top:8px;padding:6px 10px;background:#F8FAFC;border:1px solid #e2e8f0;border-radius:8px;font-size:8.3pt;">
                <strong style="color:#5C1224;">${esc(loc.domainSummaryTitle)}:</strong>
                <span style="margin:0 6px;font-weight:700;color:#0f172a;">${esc(summaryLine)}</span>
                ${supportList}
              </div>
            </div>
          </div>
        </section>
      `);
    });
  }

  // كتلة ملاحظات المربيات والأساتذة عند توفرها
  const contributorsWithNotes = (report.contributors || []).filter(
    (c) => c.generalNotes || c.difficulties || c.supportNeeded || c.recommendations
  );
  if (contributorsWithNotes.length > 0) {
    blocks.push(`
      <section dir="rtl" class="avoid-break" style="margin-top:14px;border:1px solid #BAE6FD;border-radius:10px;overflow:hidden;">
        <div style="background:#7A1C32;color:#ffffff;padding:7px 12px;font-weight:800;font-size:9.8pt;">
          ملاحظات وتوصيات المربيات والأساتذة — Observations pédagogiques
        </div>
        <div style="padding:10px;">
          ${contributorsWithNotes
            .map((c) => {
              const cLoc = getSpecialtyLocale(c.specialty);
              const cAlign = cLoc.dir === 'ltr' ? 'left' : 'right';
              return `<div dir="${cLoc.dir}" style="border:1px solid #e2e8f0;background:#F8FAFC;border-radius:8px;padding:8px 10px;margin-bottom:8px;text-align:${cAlign};">
                <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:5px;">
                  <strong style="color:#5C1224;font-size:9.2pt;">${esc(c.teacherName)}</strong>
                  <span style="font-size:8.2pt;color:#0369A1;font-weight:700;">${esc(cLoc.sectionTitle)}</span>
                </div>
                ${c.generalNotes ? `<div style="font-size:8.5pt;margin-top:2px;"><strong>${esc(cLoc.generalNotesLabel)}:</strong> ${esc(c.generalNotes)}</div>` : ''}
                ${c.difficulties ? `<div style="font-size:8.5pt;margin-top:2px;"><strong>${esc(cLoc.difficultiesLabel)}:</strong> ${esc(c.difficulties)}</div>` : ''}
                ${c.supportNeeded ? `<div style="font-size:8.5pt;margin-top:2px;"><strong>${esc(cLoc.supportNeededLabel)}:</strong> ${esc(c.supportNeeded)}</div>` : ''}
                ${c.recommendations ? `<div style="font-size:8.5pt;margin-top:2px;"><strong>${esc(cLoc.recommendationsLabel)}:</strong> ${esc(c.recommendations)}</div>` : ''}
              </div>`;
            })
            .join('')}
        </div>
      </section>
    `);
  }

  // كتلة المصادقة الإدارية وخانات التوقيعات الرسمية
  const adminValidationBanner = isAdminValidated
    ? `<div dir="rtl" style="margin-bottom:12px;border:1.5px solid #86efac;background:#f0fdf4;border-radius:10px;padding:9px 13px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
        <div>
          <div style="font-weight:800;font-size:9.5pt;color:#15803d;">✓ مصادق عليها رسمياً من طرف إدارة ${esc(inst.nameAr)}</div>
          <div dir="ltr" style="font-size:8.2pt;color:#166534;font-weight:600;text-align:right;">Validée officiellement par la direction — ${esc(inst.nameFr)}</div>
        </div>
        <div dir="ltr" style="background:#ffffff;border:1px solid #86efac;border-radius:8px;padding:4px 10px;font-size:8.3pt;font-weight:800;color:#15803d;white-space:nowrap;">
          Validée le ${esc(validatedDateLabel)}
        </div>
      </div>`
    : '';

  // تجميع التوقيعات الإلكترونية الفعلية للمربيات والأساتذة المشاركين في تقييم هذا الطفل
  const signedContributors = (report.contributors || []).filter(
    (c) => Boolean(c.teacherSignatureDataUrl)
  );
  const teacherSignaturesHtml =
    signedContributors.length > 0
      ? `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;padding-top:6px;">
          ${signedContributors
            .map((c) => {
              const sDate = c.teacherSignedAt
                ? new Date(c.teacherSignedAt).toLocaleDateString('fr-FR', {
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                  })
                : '';
              return `<div style="text-align:center;min-width:92px;">
                <img src="${esc(c.teacherSignatureDataUrl)}" alt="${esc(c.teacherName)}" style="max-height:40px;max-width:110px;object-fit:contain;display:block;margin:0 auto;" />
                <div style="font-size:7.2pt;font-weight:700;color:#0f172a;margin-top:2px;">${esc(c.teacherName)}</div>
                <div style="font-size:6.6pt;color:#475569;">${esc(c.specialty)}${sDate ? ` • ${esc(sDate)}` : ''}</div>
              </div>`;
            })
            .join('')}
        </div>`
      : `<div style="height:56px;"></div>`;

  // الخاتم الرسمي الموحد للإدارة لا يظهر إلا بعد المصادقة الإدارية الرسمية فقط
  const adminStampHtml = isAdminValidated
    ? `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding-top:6px;">
        ${renderOfficialStampHtml(inst, { size: 92, logoSrcOverride: monoLogoSrc })}
      </div>`
    : `<div style="height:56px;"></div>`;

  blocks.push(`
    <section dir="rtl" class="avoid-break" style="margin-top:16px;">
      ${adminValidationBanner}
      <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:12px;">
        <div style="border:1.5px solid #7A1C32;border-radius:10px;padding:10px;min-height:118px;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="text-align:center;border-bottom:1px dashed #cbd5e1;padding-bottom:6px;">
            <div style="font-weight:800;font-size:9.2pt;color:#5C1224;">إمضاء الإدارة</div>
            <div dir="ltr" style="font-size:7.8pt;color:#0369A1;">Signature de la direction</div>
          </div>
          ${adminStampHtml}
        </div>

        <div style="border:1.5px solid #0284C7;border-radius:10px;padding:10px;min-height:104px;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="text-align:center;border-bottom:1px dashed #cbd5e1;padding-bottom:6px;">
            <div style="font-weight:800;font-size:9.2pt;color:#5C1224;">إمضاء المربية أو الأستاذ</div>
            <div dir="ltr" style="font-size:7.8pt;color:#0369A1;">Signature de l'éducatrice / de l'enseignant(e)</div>
          </div>
          ${teacherSignaturesHtml}
        </div>

        <div style="border:1.5px solid #64748b;border-radius:10px;padding:10px;min-height:104px;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="text-align:center;border-bottom:1px dashed #cbd5e1;padding-bottom:6px;">
            <div style="font-weight:800;font-size:9.2pt;color:#5C1224;">إمضاء ولي الأمر</div>
            <div dir="ltr" style="font-size:7.8pt;color:#0369A1;">Signature du parent</div>
          </div>
          <div style="height:56px;"></div>
        </div>
      </div>
    </section>
  `);

  return { safeFileName, footerText, blocks };
}

/**
 * تنزيل تقرير الطفل مباشرة بصيغة PDF A4 (دون نوافذ منبثقة) مع توزيع منظم للكتل عبر الصفحات
 * ودعم كامل للعربية RTL والفرنسية LTR وعزل تام لبيانات الطفل المحدد فقط.
 */
export async function downloadOfficialChildReportPdfDirect(
  report: ParentPortalResponse
): Promise<boolean> {
  const monoLogoSrc = await toMonochromeLogoDataUrl(resolveOfficialLogoSrc(report.institution));
  const built = buildOfficialChildReportBlocks(report, monoLogoSrc);
  if (!built) return false;

  const [{ jsPDF }, html2canvasMod] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const html2canvas = html2canvasMod.default;

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 11;
  const marginTop = 11;
  const marginBottom = 14;
  const contentWidthMm = pageWidth - marginX * 2;
  const usableHeightMm = pageHeight - marginTop - marginBottom;

  const host = document.createElement('div');
  host.setAttribute('dir', 'rtl');
  host.style.position = 'fixed';
  host.style.left = '-12000px';
  host.style.top = '0';
  host.style.width = '760px';
  host.style.background = '#ffffff';
  host.style.color = '#0f172a';
  host.style.fontFamily = "'Noto Sans Arabic', 'Cairo', 'Inter', 'Segoe UI', Tahoma, Arial, sans-serif";
  host.style.boxSizing = 'border-box';
  document.body.appendChild(host);

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    let cursorY = marginTop;
    let pageCount = 1;

    for (const blockHtml of built.blocks) {
      host.innerHTML = `<div style="padding:2px 4px 6px 4px;background:#ffffff;">${blockHtml}</div>`;
      const canvas = await html2canvas(host, safeCanvasOpts('#ffffff'));

      const blockHeightMm = (canvas.height * contentWidthMm) / canvas.width;

      if (blockHeightMm <= usableHeightMm) {
        // إذا لم تتسع الكتلة في المساحة المتبقية ننتقل لصفحة جديدة لتجنب قصّ النصوص
        if (cursorY > marginTop && cursorY + blockHeightMm > pageHeight - marginBottom) {
          pdf.addPage();
          pageCount++;
          cursorY = marginTop;
        }
        const imgData = canvas.toDataURL('image/png');
        pdf.addImage(imgData, 'PNG', marginX, cursorY, contentWidthMm, blockHeightMm, undefined, 'NONE');
        cursorY += blockHeightMm + 2;
      } else {
        // للكتل الطويلة جداً (مجال يحتوي مهارات كثيرة): نقسّمها إلى شرائح نظيفة
        if (cursorY > marginTop) {
          pdf.addPage();
          pageCount++;
          cursorY = marginTop;
        }
        const pxPerMm = canvas.width / contentWidthMm;
        const sliceHeightPx = Math.floor(usableHeightMm * pxPerMm);
        let offsetY = 0;
        while (offsetY < canvas.height) {
          const currentSlicePx = Math.min(sliceHeightPx, canvas.height - offsetY);
          const sliceCanvas = document.createElement('canvas');
          sliceCanvas.width = canvas.width;
          sliceCanvas.height = currentSlicePx;
          const ctx = sliceCanvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            ctx.drawImage(
              canvas,
              0,
              offsetY,
              canvas.width,
              currentSlicePx,
              0,
              0,
              canvas.width,
              currentSlicePx
            );
          }
          const sliceHeightMm = (currentSlicePx * contentWidthMm) / canvas.width;
          pdf.addImage(
            sliceCanvas.toDataURL('image/png'),
            'PNG',
            marginX,
            marginTop,
            contentWidthMm,
            sliceHeightMm,
            undefined,
            'FAST'
          );
          offsetY += currentSlicePx;
          if (offsetY < canvas.height) {
            pdf.addPage();
            pageCount++;
            cursorY = marginTop;
          } else {
            cursorY = marginTop + sliceHeightMm + 2;
          }
        }
      }
    }

    // ترقيم الصفحات في أسفل كل صفحة A4
    for (let i = 1; i <= pageCount; i++) {
      pdf.setPage(i);
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`Page ${i} / ${pageCount}`, marginX, pageHeight - 6);
      pdf.text(
        report.institution.nameFr || 'Institution Al-Sanabel',
        pageWidth - marginX,
        pageHeight - 6,
        { align: 'right' }
      );
    }

    savePdfReliable(pdf, `${built.safeFileName}.pdf`);
    return true;
  } finally {
    document.body.removeChild(host);
  }
}

/**
 * استمارة تقييم مكتسبات الطفل الرسمية (Fiche d'évaluation des acquis de l'enfant) بصيغة A4 للطباعة.
 */
export function printOfficialChildReport(report: ParentPortalResponse): boolean {
  const built = buildOfficialChildReportBlocks(report);
  if (!built) return false;

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${esc(built.safeFileName)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&family=Noto+Sans+Arabic:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 13mm 12mm 17mm 12mm;
      @bottom-right {
        content: "${built.footerText}";
        font-family: "Noto Sans Arabic", Tahoma, Arial, sans-serif;
        font-size: 8pt;
        color: #64748b;
      }
      @bottom-left {
        content: "Page " counter(page) " / " counter(pages);
        font-family: "Inter", Arial, sans-serif;
        font-size: 8pt;
        color: #64748b;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Noto Sans Arabic", "Inter", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    [dir="ltr"] { font-family: "Inter", "Noto Sans Arabic", Arial, sans-serif; }
    .avoid-break { break-inside: avoid; page-break-inside: avoid; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    thead { display: table-header-group; }
    .print-bar {
      background: #7A1C32; color: #fff; padding: 10px 16px;
      display: flex; justify-content: space-between; align-items: center;
      font-size: 12px;
    }
    .print-bar button {
      background: #fff; color: #7A1C32; border: none; border-radius: 8px;
      padding: 6px 14px; font-weight: 700; cursor: pointer; font-family: inherit;
    }
    .sheet { max-width: 210mm; margin: 0 auto; padding: 14px 18px 24px 18px; }
    @media print {
      .print-bar { display: none !important; }
      .sheet { padding: 0; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <span>استمارة تقييم مكتسبات الطفل — Fiche d'évaluation des acquis de l'enfant</span>
    <button onclick="window.print()">طباعة / تنزيل PDF</button>
  </div>
  <div class="sheet">
    ${built.blocks.join('\n')}
  </div>
</body>
</html>`;

  return openPrintHtml(html);
}

/**
 * طباعة بطاقات دخول أولياء الأمور PDF (للإدارة فقط).
 */
export function printCredentialsBatch(
  inst: InstitutionSettingsDto,
  credentials: GeneratedCredentialDto[]
): boolean {
  const footerText = `${inst.nameAr} — بيانات الدخول السرية لأولياء الأمور`.replace(/"/g, "'");
  const qrSvg = renderQrCodeImgHtml(OFFICIAL_PORTAL_URL, 68);

  const cardsHtml = credentials
    .map(
      (c) => `<div class="cred-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1.5px solid #7A1C32;padding-bottom:6px;margin-bottom:8px;">
          <div style="display:flex;align-items:center;gap:8px;">
            ${renderLogoHtml(inst, 34)}
            <div>
              <div style="font-weight:800;font-size:9.5pt;color:#5C1224;">${esc(inst.nameAr)}</div>
              <div dir="ltr" style="font-size:7.5pt;color:#0369A1;text-align:right;">${esc(inst.nameFr)}</div>
            </div>
          </div>
          <span style="background:#E0F2FE;color:#075985;font-family:monospace;font-weight:800;font-size:9pt;padding:2px 8px;border-radius:6px;">${esc(c.classCode)}</span>
        </div>

        <div style="font-size:9pt;line-height:1.65;">
          <div><strong>اسم الطفل:</strong> <span style="color:#5C1224;font-weight:800;">${esc(c.childName)}</span></div>
          <div><strong>المستوى:</strong> <span dir="ltr">${esc(c.levelNameFr)}</span> — <strong>القسم:</strong> <span dir="ltr">${esc(c.classCode)}</span></div>
          <div style="margin-top:6px;background:#F0F9FF;border:1px solid #BAE6FD;border-radius:8px;padding:7px 9px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:8.2pt;color:#475569;">اسم المستخدم (Identifiant):</span>
              <strong dir="ltr" style="font-family:monospace;font-size:10pt;color:#0f172a;">${esc(c.username)}</strong>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;border-top:1px dashed #BAE6FD;padding-top:4px;">
              <span style="font-size:8.2pt;color:#475569;">كلمة المرور الأولية (Mot de passe):</span>
              ${
                c.temporaryPassword
                  ? `<strong dir="ltr" style="font-family:monospace;font-size:10pt;color:#7A1C32;">${esc(c.temporaryPassword)}</strong>`
                  : `<span style="font-size:7.8pt;color:#64748b;">مشفّرة — أعد التعيين لإصدار كلمة جديدة</span>`
              }
            </div>
          </div>
          <div style="margin-top:6px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="font-size:7.3pt;color:#64748b;line-height:1.45;">
              امسح رمز QR بكاميرا الهاتف لفتح بوابة السنابل مباشرة.
            </div>
            ${qrSvg ? `<div style="flex-shrink:0;">${qrSvg}</div>` : ''}
          </div>
        </div>
      </div>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>Impression_Identifiants_Parents</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 11mm 10mm 15mm 10mm;
      @bottom-right { content: "${footerText}"; font-family: "Noto Sans Arabic", Tahoma, Arial, sans-serif; font-size: 8pt; color: #64748b; }
      @bottom-left { content: "Page " counter(page) " / " counter(pages); font-family: Arial, sans-serif; font-size: 8pt; color: #64748b; }
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "Noto Sans Arabic", Tahoma, Arial, sans-serif; color: #0f172a; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .print-bar { background: #7A1C32; color: #fff; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; font-size: 12px; }
    .print-bar button { background: #fff; color: #7A1C32; border: none; border-radius: 8px; padding: 6px 14px; font-weight: 700; cursor: pointer; font-family: inherit; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; padding: 12px; max-width: 210mm; margin: 0 auto; }
    .cred-card { border: 1.5px dashed #94a3b8; border-radius: 10px; padding: 10px 12px; background: #fff; break-inside: avoid; page-break-inside: avoid; }
    @media print { .print-bar { display: none !important; } .grid { padding: 0; max-width: 100%; } }
  </style>
</head>
<body>
  <div class="print-bar">
    <span>بطاقات دخول أولياء الأمور (${credentials.length} بطاقة) — قابلة للقص والطباعة PDF</span>
    <button onclick="window.print()">طباعة / تنزيل PDF</button>
  </div>
  <div class="grid">${cardsHtml}</div>
</body>
</html>`;

  return openPrintHtml(html);
}

/**
 * طباعة بطاقات دخول المربيات والأساتذة PDF (للإدارة فقط).
 */
export function printTeacherCredentialsBatch(
  inst: InstitutionSettingsDto,
  credentials: TeacherGeneratedCredentialDto[]
): boolean {
  const footerText = `${inst.nameAr} — بيانات دخول الأطر التربوية`.replace(/"/g, "'");
  const cardsHtml = credentials
    .map(
      (c) => `<div class="cred-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1.5px solid #7A1C32;padding-bottom:6px;margin-bottom:8px;">
          <div style="display:flex;align-items:center;gap:8px;">
            ${renderLogoHtml(inst, 34)}
            <div>
              <div style="font-weight:800;font-size:9.5pt;color:#5C1224;">${esc(inst.nameAr)}</div>
              <div style="font-size:7.8pt;color:#0369A1;">حساب الأطر التربوية — Compte Enseignant</div>
            </div>
          </div>
          <span style="background:#E0F2FE;color:#075985;font-weight:800;font-size:8.5pt;padding:2px 8px;border-radius:6px;">${esc(c.specialties.join(' / '))}</span>
        </div>
        <div style="font-size:9pt;line-height:1.65;">
          <div><strong>الأستاذ(ة) / المربية:</strong> <span style="color:#5C1224;font-weight:800;">${esc(c.fullName)}</span></div>
          <div><strong>الأقسام المسندة:</strong> <span dir="ltr">${esc(c.classes.join(', ') || '—')}</span></div>
          <div style="margin-top:6px;background:#F0F9FF;border:1px solid #BAE6FD;border-radius:8px;padding:7px 9px;">
            <div style="display:flex;justify-content:space-between;">
              <span style="font-size:8.2pt;color:#475569;">اسم المستخدم (Identifiant):</span>
              <strong dir="ltr" style="font-family:monospace;font-size:10pt;">${esc(c.username)}</strong>
            </div>
            <div style="display:flex;justify-content:space-between;margin-top:4px;border-top:1px dashed #BAE6FD;padding-top:4px;">
              <span style="font-size:8.2pt;color:#475569;">كلمة المرور الأولية:</span>
              ${
                c.temporaryPassword
                  ? `<strong dir="ltr" style="font-family:monospace;font-size:10pt;color:#7A1C32;">${esc(c.temporaryPassword)}</strong>`
                  : `<span style="font-size:7.8pt;color:#64748b;">مشفّرة — أعد التعيين لإصدار كلمة جديدة</span>`
              }
            </div>
          </div>
        </div>
      </div>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>Impression_Identifiants_Enseignants</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 11mm 10mm 15mm 10mm;
      @bottom-right { content: "${footerText}"; font-family: "Noto Sans Arabic", Tahoma, Arial, sans-serif; font-size: 8pt; color: #64748b; }
      @bottom-left { content: "Page " counter(page) " / " counter(pages); font-family: Arial, sans-serif; font-size: 8pt; color: #64748b; }
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "Noto Sans Arabic", Tahoma, Arial, sans-serif; color: #0f172a; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .print-bar { background: #7A1C32; color: #fff; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; font-size: 12px; }
    .print-bar button { background: #fff; color: #7A1C32; border: none; border-radius: 8px; padding: 6px 14px; font-weight: 700; cursor: pointer; font-family: inherit; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; padding: 12px; max-width: 210mm; margin: 0 auto; }
    .cred-card { border: 1.5px dashed #94a3b8; border-radius: 10px; padding: 10px 12px; background: #fff; break-inside: avoid; page-break-inside: avoid; }
    @media print { .print-bar { display: none !important; } .grid { padding: 0; max-width: 100%; } }
  </style>
</head>
<body>
  <div class="print-bar">
    <span>بطاقات دخول المربيات والأساتذة (${credentials.length} بطاقة)</span>
    <button onclick="window.print()">طباعة / تنزيل PDF</button>
  </div>
  <div class="grid">${cardsHtml}</div>
</body>
</html>`;

  return openPrintHtml(html);
}

/**
 * طباعة قائمة الأطفال الذين يحتاجون إلى متابعة تربوية بصيغة A4 PDF.
 */
export function printFollowUpListPdf(
  inst: InstitutionSettingsDto,
  subtitle: string,
  rows: AdminAnalyticsResponse['followUpList']
): boolean {
  const footerText = `${inst.nameAr} — قائمة المتابعة التربوية`.replace(/"/g, "'");
  const trHtml = rows
    .map(
      (r, i) => `<tr>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;">${i + 1}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;font-weight:700;color:#5C1224;">${esc(r.childName)}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;" dir="ltr">${esc(r.classCode)} (${esc(r.levelCode)})</td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${esc(r.domainTitle)}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;font-size:8.2pt;">${esc(r.unacquiredSkills.join(' • '))}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;text-align:center;font-weight:700;color:#b91c1c;">${r.unacquiredCount} / ${r.evaluatedCount}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;">${esc(r.teacherName)}</td>
        <td style="padding:6px;border:1px solid #cbd5e1;font-weight:700;">${esc(r.priorityLabelAr)}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>Liste_Suivi_Pedagogique</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 landscape;
      margin: 12mm 10mm 15mm 10mm;
      @bottom-right { content: "${footerText}"; font-family: "Noto Sans Arabic", Tahoma, Arial, sans-serif; font-size: 8pt; color: #64748b; }
      @bottom-left { content: "Page " counter(page) " / " counter(pages); font-family: Arial, sans-serif; font-size: 8pt; color: #64748b; }
    }
    body { margin: 0; font-family: "Noto Sans Arabic", Tahoma, Arial, sans-serif; color: #0f172a; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .print-bar { background: #7A1C32; color: #fff; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; font-size: 12px; }
    .print-bar button { background: #fff; color: #7A1C32; border: none; border-radius: 8px; padding: 6px 14px; font-weight: 700; cursor: pointer; font-family: inherit; }
    .wrap { padding: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 8.8pt; margin-top: 10px; }
    tr { break-inside: avoid; }
    @media print { .print-bar { display: none !important; } .wrap { padding: 0; } }
  </style>
</head>
<body>
  <div class="print-bar">
    <span>قائمة الأطفال الذين يحتاجون إلى متابعة تربوية (${rows.length} حالة)</span>
    <button onclick="window.print()">طباعة / تنزيل PDF</button>
  </div>
  <div class="wrap">
    <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #7A1C32;padding-bottom:8px;">
      <div style="display:flex;align-items:center;gap:10px;">
        ${renderLogoHtml(inst, 46)}
        <div>
          <div style="font-weight:800;font-size:12pt;color:#5C1224;">${esc(inst.nameAr)}</div>
          <div style="font-size:9.5pt;font-weight:700;color:#7A1C32;">قائمة الأطفال الذين يحتاجون إلى متابعة تربوية</div>
        </div>
      </div>
      <div style="font-size:8.5pt;color:#475569;">${esc(subtitle)}</div>
    </div>
    <table>
      <thead>
        <tr style="background:#F0F9FF;color:#075985;">
          <th style="padding:6px;border:1px solid #BAE6FD;">#</th>
          <th style="padding:6px;border:1px solid #BAE6FD;">اسم الطفل</th>
          <th style="padding:6px;border:1px solid #BAE6FD;">القسم والمستوى</th>
          <th style="padding:6px;border:1px solid #BAE6FD;">المجال</th>
          <th style="padding:6px;border:1px solid #BAE6FD;">المهارات غير المكتسبة</th>
          <th style="padding:6px;border:1px solid #BAE6FD;">العدد</th>
          <th style="padding:6px;border:1px solid #BAE6FD;">الأستاذ(ة)</th>
          <th style="padding:6px;border:1px solid #BAE6FD;">درجة الأولوية</th>
        </tr>
      </thead>
      <tbody>${trHtml}</tbody>
    </table>
  </div>
</body>
</html>`;

  return openPrintHtml(html);
}


/**
 * قالب A4 مشترك للوائح المؤسسة وتقارير الأقسام (يدعم العربية RTL والفرنسية LTR والشعار الرسمي).
 */
function buildInstitutionalA4Document(
  inst: InstitutionSettingsDto,
  {
    docTitleAr,
    docTitleFr,
    subtitle,
    bodyHtml,
  }: {
    docTitleAr: string;
    docTitleFr: string;
    subtitle: string;
    bodyHtml: string;
  }
): string {
  const printedAt = new Date().toLocaleDateString('ar-MA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${esc(docTitleAr)} — ${esc(inst.nameFr)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Noto Sans Arabic', 'Cairo', 'Segoe UI', Tahoma, sans-serif;
      color: #1e293b;
      margin: 0;
      padding: 0;
      background: #fff;
      font-size: 11.5px;
      line-height: 1.5;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      border-bottom: 3px solid #7A1C32;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand h1 { margin: 0; font-size: 15px; color: #7A1C32; font-weight: 800; }
    .brand .fr { font-size: 11px; color: #0369A1; font-weight: 700; direction: ltr; text-align: right; }
    .brand .addr { font-size: 10px; color: #64748b; }
    .doc-meta { text-align: left; font-size: 10px; color: #475569; }
    .title-box {
      background: #F0F9FF;
      border: 1px solid #BAE6FD;
      border-right: 4px solid #7A1C32;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
    }
    .title-box h2 { margin: 0; font-size: 14px; color: #7A1C32; }
    .title-box .fr-title { font-size: 11px; color: #0369A1; font-weight: 700; direction: ltr; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      font-size: 11px;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th {
      background: #7A1C32;
      color: #fff;
      padding: 7px 8px;
      text-align: right;
      font-weight: 700;
      border: 1px solid #68162A;
    }
    td {
      padding: 6px 8px;
      border: 1px solid #cbd5e1;
      vertical-align: middle;
    }
    tbody tr:nth-child(even) { background: #f8fafc; }
    .badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      border: 1px solid #cbd5e1;
      background: #f1f5f9;
      color: #334155;
    }
    .badge-ok { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
    .badge-sub { background: #f0f9ff; border-color: #bae6fd; color: #075985; }
    .badge-warn { background: #fffbeb; border-color: #fde68a; color: #92400e; }
    .mono { font-family: ui-monospace, Consolas, monospace; direction: ltr; display: inline-block; }
    .footer {
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      ${renderLogoHtml(inst, 56)}
      <div>
        <h1>${esc(inst.nameAr)}</h1>
        <div class="fr">${esc(inst.nameFr)}</div>
        <div class="addr">${esc(inst.address)}</div>
      </div>
    </div>
    <div class="doc-meta">
      <div>تاريخ الاستخراج: ${esc(printedAt)}</div>
      <div>${esc(subtitle)}</div>
    </div>
  </div>
  <div class="title-box">
    <div>
      <h2>${esc(docTitleAr)}</h2>
      <div class="fr-title">${esc(docTitleFr)}</div>
    </div>
  </div>
  ${bodyHtml}
  <div style="margin-top:18px;display:flex;justify-content:flex-end;page-break-inside:avoid;">
    <div style="text-align:center;">
      <div style="font-size:10px;font-weight:800;color:#5C1224;margin-bottom:4px;">خاتم الإدارة — Cachet de la direction</div>
      ${renderOfficialStampHtml(inst, { size: 96 })}
    </div>
  </div>
  <div class="footer">
    <span>${esc(inst.nameAr)} — ${esc(inst.nameFr)}</span>
    <span>وثيقة تربوية رسمية قابلة للطباعة A4</span>
  </div>
</body>
</html>`;
}

/**
 * طباعة وتصدير لائحة الأطفال (PDF A4).
 */
export function printChildrenListPdf(
  inst: InstitutionSettingsDto,
  children: Array<{
    fullName: string;
    levelCode: string;
    levelNameFr: string;
    classCode: string;
    parents?: Array<{ fullName: string; username: string | null; email: string | null }>;
  }>,
  filterLabel = 'جميع الأقسام والمستويات'
): boolean {
  const rowsHtml = children
    .map((ch, idx) => {
      const parent = ch.parents?.[0];
      return `<tr>
        <td>${idx + 1}</td>
        <td><strong>${esc(ch.fullName)}</strong></td>
        <td><span class="mono">${esc(ch.levelCode)}</span> — ${esc(ch.levelNameFr)}</td>
        <td><span class="mono"><strong>${esc(ch.classCode)}</strong></span></td>
        <td>${esc(parent?.fullName || '—')}</td>
        <td><span class="mono">${esc(parent?.username || parent?.email || '—')}</span></td>
      </tr>`;
    })
    .join('');

  const bodyHtml = `<table>
    <thead>
      <tr>
        <th style="width:36px;">#</th>
        <th>الاسم الكامل للطفل</th>
        <th>المستوى الدراسي</th>
        <th>القسم</th>
        <th>ولي الأمر</th>
        <th>معرّف الدخول</th>
      </tr>
    </thead>
    <tbody>${rowsHtml || '<tr><td colspan="6" style="text-align:center;">لا يوجد أطفال مسجلون.</td></tr>'}</tbody>
  </table>`;

  return openPrintHtml(
    buildInstitutionalA4Document(inst, {
      docTitleAr: `لائحة الأطفال المسجلين (${children.length})`,
      docTitleFr: `Liste officielle des enfants — ${filterLabel}`,
      subtitle: filterLabel,
      bodyHtml,
    })
  );
}

/**
 * طباعة وتصدير لائحة المربيات والأساتذة (PDF A4).
 */
export function printTeachersListPdf(
  inst: InstitutionSettingsDto,
  teachers: Array<{
    fullName: string;
    username: string | null;
    email: string | null;
    specialties: string[];
    isActive: boolean;
    lastLogin?: string | null;
    assignments: Array<{ classCode: string; specialty: string }>;
  }>
): boolean {
  const rowsHtml = teachers
    .map((t, idx) => {
      const classesText =
        t.assignments.length > 0
          ? t.assignments.map((a) => `${a.classCode} (${a.specialty})`).join(' • ')
          : 'غير مسند';
      const lastLoginText = t.lastLogin
        ? new Date(t.lastLogin).toLocaleDateString('ar-MA')
        : 'لم يسجل الدخول بعد';
      return `<tr>
        <td>${idx + 1}</td>
        <td><strong>${esc(t.fullName)}</strong></td>
        <td><span class="mono">${esc(t.username || t.email || '—')}</span></td>
        <td>${esc(t.specialties.join(' / '))}</td>
        <td>${esc(classesText)}</td>
        <td><span class="badge ${t.isActive ? 'badge-ok' : 'badge-warn'}">${t.isActive ? 'مفعّل' : 'معطّل'}</span></td>
        <td>${esc(lastLoginText)}</td>
      </tr>`;
    })
    .join('');

  const bodyHtml = `<table>
    <thead>
      <tr>
        <th style="width:36px;">#</th>
        <th>الاسم الكامل</th>
        <th>اسم المستخدم</th>
        <th>التخصص</th>
        <th>الأقسام المسندة</th>
        <th>الحالة</th>
        <th>آخر دخول</th>
      </tr>
    </thead>
    <tbody>${rowsHtml || '<tr><td colspan="7" style="text-align:center;">لا توجد حسابات مربيات أو أساتذة.</td></tr>'}</tbody>
  </table>`;

  return openPrintHtml(
    buildInstitutionalA4Document(inst, {
      docTitleAr: `لائحة المربيات والأساتذة (${teachers.length})`,
      docTitleFr: 'Liste des éducatrices et enseignants',
      subtitle: `إجمالي الطاقم التربوي: ${teachers.length}`,
      bodyHtml,
    })
  );
}

/**
 * تنزيل وطباعة جدول بيانات دخول المربيات والأساتذة (الاسم + اسم المستخدم + كلمة المرور + التخصص + الأقسام)
 * في ملف PDF A4 منسّق ومرتّب + بطاقات تسليم فردية في الصفحة التالية.
 */
export function printTeachersCredentialsTablePdf(
  inst: InstitutionSettingsDto,
  credentials: TeacherGeneratedCredentialDto[]
): boolean {
  const rowsHtml = credentials
    .map((c, idx) => {
      const classesText = c.classes.length > 0 ? c.classes.join(' • ') : '—';
      const pinHtml = c.temporaryPassword
        ? `<span style="display:inline-block;background:#FDF2F4;border:1px solid #F5B8C6;color:#7A1C32;font-family:monospace;font-size:10.5pt;font-weight:800;letter-spacing:1.5px;padding:2px 8px;border-radius:6px;" dir="ltr">${esc(c.temporaryPassword)}</span>`
        : `<span style="font-size:8pt;color:#64748b;">مشفّرة</span>`;
      return `<tr>
        <td style="text-align:center;font-weight:700;color:#475569;">${idx + 1}</td>
        <td><strong style="color:#5C1224;">${esc(c.fullName)}</strong></td>
        <td><span class="mono" style="font-weight:700;color:#0F172A;">${esc(c.username)}</span></td>
        <td style="text-align:center;">${pinHtml}</td>
        <td><span style="display:inline-block;background:#E0F2FE;color:#075985;font-weight:700;font-size:8pt;padding:2px 7px;border-radius:5px;">${esc(c.specialties.join(' / '))}</span></td>
        <td dir="ltr" style="font-family:monospace;font-size:8.3pt;font-weight:600;color:#334155;">${esc(classesText)}</td>
      </tr>`;
    })
    .join('');

  const cardsHtml = credentials
    .map(
      (c) => `<div style="border:1.2px dashed #7A1C32;border-radius:10px;padding:10px 12px;background:#fff;break-inside:avoid;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:5px;margin-bottom:6px;">
          <strong style="font-size:9.2pt;color:#5C1224;">${esc(c.fullName)}</strong>
          <span style="background:#E0F2FE;color:#075985;font-size:7.6pt;font-weight:700;padding:1px 6px;border-radius:4px;">${esc(c.specialties.join(' / '))}</span>
        </div>
        <div style="font-size:8.4pt;color:#475569;margin-bottom:5px;">
          <strong>الأقسام:</strong> <span dir="ltr" style="font-family:monospace;">${esc(c.classes.join(', ') || '—')}</span>
        </div>
        <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:7px;padding:6px 8px;font-size:8.6pt;">
          <div style="display:flex;justify-content:space-between;gap:8px;">
            <span style="color:#475569;">اسم المستخدم:</span>
            <strong dir="ltr" style="font-family:monospace;color:#0F172A;">${esc(c.username)}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;gap:8px;margin-top:4px;padding-top:4px;border-top:1px dashed #CBD5E1;">
            <span style="color:#475569;">كلمة المرور:</span>
            <strong dir="ltr" style="font-family:monospace;font-size:10pt;color:#7A1C32;letter-spacing:1.5px;">${esc(c.temporaryPassword || 'مشفّرة')}</strong>
          </div>
        </div>
      </div>`
    )
    .join('');

  const bodyHtml = `
    <div style="margin-bottom:10px;padding:8px 12px;border-radius:8px;background:#FDF2F4;border:1px solid #F5B8C6;font-size:8.6pt;color:#5C1224;">
      <strong>وثيقة إدارية سرية:</strong> تتضمن أسماء المستخدمين وكلمات المرور الدائمة الخاصة بالمربيات والأساتذة (حفظ كملف PDF أو طباعة على ورق A4).
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:32px;text-align:center;">#</th>
          <th>الاسم الكامل</th>
          <th>اسم المستخدم (Identifiant)</th>
          <th style="width:110px;text-align:center;">كلمة المرور</th>
          <th>التخصصات</th>
          <th>الأقسام المسندة</th>
        </tr>
      </thead>
      <tbody>${rowsHtml || '<tr><td colspan="6" style="text-align:center;">لا توجد حسابات مربيات أو أساتذة.</td></tr>'}</tbody>
    </table>
    ${
      credentials.length > 0
        ? `<div style="page-break-before:always;margin-top:12px;">
            <h3 style="margin:0 0 10px;font-size:11pt;color:#5C1224;border-bottom:1.5px solid #7A1C32;padding-bottom:4px;">
              بطاقات تسليم فردية للمربيات والأساتذة (قابلة للقص والتسليم)
            </h3>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
              ${cardsHtml}
            </div>
          </div>`
        : ''
    }`;

  return openPrintHtml(
    buildInstitutionalA4Document(inst, {
      docTitleAr: `بيانات دخول المربيات والأساتذة (${credentials.length})`,
      docTitleFr: 'Identifiants des éducatrices et enseignants',
      subtitle: `وثيقة رسمية منسّقة • إجمالي الحسابات: ${credentials.length}`,
      bodyHtml,
    })
  );
}

/**
 * إنشاء وتنزيل ملف PDF حقيقي مباشرة على الهاتف والحاسوب (دون فتح نوافذ منبثقة أو خطوات إضافية)
 * لبيانات دخول المربيات والأساتذة بصيغة A4 ودعم كامل للغة العربية RTL والفرنسية LTR.
 */
export async function downloadTeachersCredentialsPdfDirect(
  inst: InstitutionSettingsDto,
  credentials: TeacherGeneratedCredentialDto[],
  filename = 'بيانات_دخول_المربيات_والأساتذة.pdf'
): Promise<boolean> {
  const [{ jsPDF }, html2canvasMod, monoLogoSrc] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
    toMonochromeLogoDataUrl(resolveOfficialLogoSrc(inst)),
  ]);
  const html2canvas = html2canvasMod.default;

  const container = document.createElement('div');
  container.setAttribute('dir', 'rtl');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '794px';
  container.style.background = '#ffffff';
  container.style.color = '#0f172a';
  container.style.padding = '32px 34px';
  container.style.fontFamily = "'Cairo', 'Tajawal', 'Segoe UI', Tahoma, Arial, sans-serif";
  container.style.boxSizing = 'border-box';

  const dateStr = new Date().toLocaleDateString('ar-MA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const rowsHtml = credentials
    .map((c, idx) => {
      const classesText = c.classes.length > 0 ? c.classes.join(' • ') : '—';
      const pinCell = c.temporaryPassword
        ? `<span style="display:inline-block;background:#FDF2F4;border:1px solid #F5B8C6;color:#7A1C32;font-family:Consolas,monospace;font-size:14px;font-weight:800;letter-spacing:2px;padding:3px 10px;border-radius:6px;" dir="ltr">${esc(c.temporaryPassword)}</span>`
        : `<span style="font-size:11px;color:#64748b;">مشفّرة — أعد التعيين</span>`;
      const rowBg = idx % 2 === 0 ? '#ffffff' : '#F8FAFC';
      return `<tr style="background:${rowBg};">
        <td style="padding:10px 8px;border:1px solid #CBD5E1;text-align:center;font-weight:700;color:#475569;font-size:12px;">${idx + 1}</td>
        <td style="padding:10px 10px;border:1px solid #CBD5E1;font-weight:800;color:#5C1224;font-size:12.5px;">${esc(c.fullName)}</td>
        <td style="padding:10px 10px;border:1px solid #CBD5E1;font-family:Consolas,monospace;font-weight:700;color:#0F172A;font-size:12px;" dir="ltr">${esc(c.username)}</td>
        <td style="padding:10px 8px;border:1px solid #CBD5E1;text-align:center;">${pinCell}</td>
        <td style="padding:10px 8px;border:1px solid #CBD5E1;font-size:11.5px;color:#075985;font-weight:700;">${esc(c.specialties.join(' / '))}</td>
        <td style="padding:10px 8px;border:1px solid #CBD5E1;font-family:Consolas,monospace;font-size:11px;color:#334155;" dir="ltr">${esc(classesText)}</td>
      </tr>`;
    })
    .join('');

  container.innerHTML = `
    <div style="border-bottom:3px solid #7A1C32;padding-bottom:14px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;gap:14px;">
      <div style="display:flex;align-items:center;gap:12px;">
        ${renderLogoHtml(inst, 56)}
        <div>
          <div style="font-size:17px;font-weight:800;color:#5C1224;line-height:1.3;">${esc(inst.nameAr)}</div>
          <div style="font-size:11.5px;font-weight:600;color:#0369A1;margin-top:2px;" dir="ltr">${esc(inst.nameFr)}</div>
          ${inst.address ? `<div style="font-size:10.5px;color:#64748B;margin-top:2px;">${esc(inst.address)}</div>` : ''}
        </div>
      </div>
      <div style="text-align:left;font-size:11px;color:#475569;">
        <div style="font-weight:800;color:#7A1C32;font-size:12px;">وثيقة رسمية — A4</div>
        <div style="margin-top:2px;">${esc(dateStr)}</div>
        <div style="margin-top:2px;font-weight:700;">العدد: ${credentials.length}</div>
      </div>
    </div>

    <div style="background:#F0F9FF;border:1px solid #BAE6FD;border-right:4px solid #7A1C32;border-radius:10px;padding:10px 14px;margin-bottom:16px;">
      <div style="font-size:15px;font-weight:800;color:#5C1224;">بيانات دخول المربيات والأساتذة</div>
      <div style="font-size:11px;color:#0369A1;margin-top:2px;" dir="ltr">Identifiants de connexion — Éducatrices et Enseignants</div>
    </div>

    <table style="width:100%;border-collapse:collapse;table-layout:auto;">
      <thead>
        <tr style="background:#7A1C32;color:#ffffff;">
          <th style="padding:10px 6px;border:1px solid #7A1C32;width:36px;text-align:center;font-size:12px;">#</th>
          <th style="padding:10px 10px;border:1px solid #7A1C32;text-align:right;font-size:12px;">الاسم الكامل</th>
          <th style="padding:10px 10px;border:1px solid #7A1C32;text-align:right;font-size:12px;">اسم المستخدم</th>
          <th style="padding:10px 8px;border:1px solid #7A1C32;width:110px;text-align:center;font-size:12px;">كلمة المرور</th>
          <th style="padding:10px 8px;border:1px solid #7A1C32;text-align:right;font-size:12px;">التخصص</th>
          <th style="padding:10px 8px;border:1px solid #7A1C32;text-align:right;font-size:12px;">الأقسام</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml || '<tr><td colspan="6" style="padding:16px;text-align:center;border:1px solid #CBD5E1;">لا توجد حسابات.</td></tr>'}
      </tbody>
    </table>

    <div style="margin-top:16px;display:flex;justify-content:flex-end;align-items:center;">
      <div style="text-align:center;">
        <div style="font-size:10.5px;font-weight:800;color:#5C1224;margin-bottom:4px;">خاتم الإدارة — Cachet de la direction</div>
        ${renderOfficialStampHtml(inst, { size: 92, logoSrcOverride: monoLogoSrc })}
      </div>
    </div>

    <div style="margin-top:12px;padding-top:10px;border-top:1px solid #E2E8F0;display:flex;justify-content:space-between;font-size:10px;color:#64748B;">
      <span>وثيقة سرية مخصصة لإدارة ${esc(inst.nameAr)}</span>
      <span dir="ltr">Sanabel Préscolaire — Document officiel A4</span>
    </div>
  `;

  document.body.appendChild(container);
  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    const canvas = await html2canvas(container, safeCanvasOpts('#ffffff'));
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    let heightLeft = imgHeight;
    let position = 0;
    pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'NONE');
    heightLeft -= pageHeight;

    while (heightLeft > 1) {
      position = heightLeft - imgHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'NONE');
      heightLeft -= pageHeight;
    }

    savePdfReliable(pdf, filename);
    return true;
  } finally {
    document.body.removeChild(container);
  }
}

/**
 * طباعة وتصدير تقرير القسم والاستمارات المصادق عليها (PDF A4).
 */
export function printClassSummaryReportPdf(
  inst: InstitutionSettingsDto,
  title: string,
  periodLabel: string,
  assessments: Array<{
    childName: string;
    classCode: string;
    levelCode: string;
    specialty: string;
    teacherName: string;
    periodNameFr: string;
    resultCount: number;
    acquiredCount: number;
    validationStatus?: string;
    updatedAt: string;
  }>
): boolean {
  const statusLabel = (st?: string) => {
    if (st === 'validated') return '<span class="badge badge-ok">مصادق عليها</span>';
    if (st === 'submitted') return '<span class="badge badge-sub">بانتظار الإدارة</span>';
    if (st === 'reopened') return '<span class="badge badge-warn">مُعاد فتحها</span>';
    return '<span class="badge">مسودة</span>';
  };

  const rowsHtml = assessments
    .map((a, idx) => {
      const pct = a.resultCount > 0 ? Math.round((a.acquiredCount / a.resultCount) * 100) : 0;
      const dateStr = a.updatedAt ? new Date(a.updatedAt).toLocaleDateString('ar-MA') : '—';
      return `<tr>
        <td>${idx + 1}</td>
        <td><strong>${esc(a.childName)}</strong></td>
        <td><span class="mono">${esc(a.classCode)}</span> (${esc(a.levelCode)})</td>
        <td>${esc(a.specialty)}</td>
        <td>${esc(a.teacherName)}</td>
        <td>${esc(a.periodNameFr)}</td>
        <td><strong>${a.acquiredCount}/${a.resultCount}</strong> (${pct}%)</td>
        <td>${statusLabel(a.validationStatus)}</td>
        <td>${esc(dateStr)}</td>
      </tr>`;
    })
    .join('');

  const bodyHtml = `<table>
    <thead>
      <tr>
        <th style="width:32px;">#</th>
        <th>الطفل</th>
        <th>القسم</th>
        <th>التخصص</th>
        <th>المربية / الأستاذ</th>
        <th>الفترة</th>
        <th>المكتسبات</th>
        <th>حالة المصادقة</th>
        <th>آخر تحديث</th>
      </tr>
    </thead>
    <tbody>${rowsHtml || '<tr><td colspan="9" style="text-align:center;">لا توجد استمارات مطابقة للفلتر المحدد.</td></tr>'}</tbody>
  </table>`;

  return openPrintHtml(
    buildInstitutionalA4Document(inst, {
      docTitleAr: title,
      docTitleFr: `Rapport de classe et fiches validées — ${periodLabel}`,
      subtitle: periodLabel,
      bodyHtml,
    })
  );
}


/**
 * بناء شهادة تقديرية مزخرفة وأنيقة للطفل (A4 عرضي) بالعربية أو الفرنسية مع هوية مؤسسة السنابل.
 */
function buildChildCertificateMarkup(params: {
  inst: InstitutionSettingsDto;
  childName: string;
  levelNameFr: string;
  classCode: string;
  schoolYearLabel: string;
  periodLabelAr: string;
  periodLabelFr: string;
  certificate: ChildCertificateDto;
  lang: 'ar' | 'fr';
  monoLogoSrc?: string;
}): string {
  const {
    inst,
    childName,
    levelNameFr,
    classCode,
    schoolYearLabel,
    periodLabelAr,
    periodLabelFr,
    certificate,
    lang,
  } = params;
  const isAr = lang === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const accent = certificate.accentColor || '#7A1C32';
  const issuedDateObj = certificate.issuedAt ? new Date(certificate.issuedAt) : new Date();
  const dateStr = issuedDateObj.toLocaleDateString(isAr ? 'ar-MA' : 'fr-FR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const heading = isAr ? 'شهادة تقديرية تربوية' : "Certificat Pédagogique d'Encouragement";
  const subHeading = isAr ? certificate.titleAr : certificate.titleFr;
  const presentedTo = isAr
    ? 'تُمنح بكل فخر واعتزاز للطفل(ة) المتألق(ة):'
    : 'Décerné avec grande fierté à l’élève :';
  const bodyMessage = isAr ? certificate.messageAr : certificate.messageFr;
  const reasonText = isAr ? certificate.reasonAr : certificate.reasonFr;
  const resolvedPeriodAr = certificate.periodNameAr || periodLabelAr;
  const resolvedPeriodFr = certificate.periodNameFr || periodLabelFr;
  const levelLine = isAr
    ? `المستوى: ${levelNameFr} — القسم: ${classCode} • ${resolvedPeriodAr} (${schoolYearLabel})`
    : `Niveau : ${levelNameFr} — Classe : ${classCode} • ${resolvedPeriodFr} (${schoolYearLabel})`;
  const dirSigLabel = isAr ? 'إدارة المؤسسة' : 'La Direction';
  const dateLabel = isAr ? `تاريخ الإصدار: ${dateStr}` : `Date de délivrance : ${dateStr}`;

  const cornerStarsSvg = `<svg width="42" height="42" viewBox="0 0 42 42" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M16 4L18.4 11.2L26 13.5L18.4 15.8L16 23L13.6 15.8L6 13.5L13.6 11.2L16 4Z" fill="#F59E0B" fill-opacity="0.72"/>
    <path d="M32 21L33.5 25.5L38 27L33.5 28.5L32 33L30.5 28.5L26 27L30.5 25.5L32 21Z" fill="#0284C7" fill-opacity="0.55"/>
    <circle cx="9" cy="31" r="2.6" fill="#7A1C32" fill-opacity="0.35"/>
  </svg>`;

  const medalRibbonSvg = `<svg width="44" height="44" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;margin:0 auto 4px;">
    <path d="M17 29L13 44L20 40.5L23.5 45L25 31" fill="#0284C7" fill-opacity="0.85"/>
    <path d="M31 29L35 44L28 40.5L24.5 45L23 31" fill="#7A1C32" fill-opacity="0.9"/>
    <circle cx="24" cy="20" r="14" fill="#FEF3C7" stroke="#F59E0B" stroke-width="2.5"/>
    <path d="M24 11.5L26.5 16.8L32.3 17.5L28 21.4L29.1 27.1L24 24.3L18.9 27.1L20 21.4L15.7 17.5L21.5 16.8L24 11.5Z" fill="#F59E0B"/>
  </svg>`;

  return `<div dir="${dir}" style="width:1040px;height:735px;background:#FFFDF9;padding:22px;box-sizing:border-box;font-family:${isAr ? "'Noto Sans Arabic','Cairo','Segoe UI',Tahoma,sans-serif" : "'Inter','Segoe UI',Arial,sans-serif"};position:relative;">
    <!-- الإطار الخارجي المزدوج المزخرف -->
    <div style="width:100%;height:100%;border:6px double #7A1C32;border-radius:20px;padding:11px;box-sizing:border-box;background:linear-gradient(135deg,#FFFDF9 0%,#FDF2F4 48%,#F0F9FF 100%);position:relative;">
      <div style="width:100%;height:100%;border:2px solid #0284C7;border-radius:13px;padding:24px 40px;box-sizing:border-box;background:rgba(255,255,255,0.95);display:flex;flex-direction:column;justify-content:space-between;text-align:center;position:relative;overflow:hidden;">
        <!-- نجوم وعناصر زخرفية طفولية خفيفة في الزوايا -->
        <div style="position:absolute;top:10px;right:12px;pointer-events:none;">${cornerStarsSvg}</div>
        <div style="position:absolute;top:10px;left:12px;transform:scaleX(-1);pointer-events:none;">${cornerStarsSvg}</div>

        <!-- الترويسة والشعار -->
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #F8DCE2;padding-bottom:12px;position:relative;z-index:1;">
          <div style="display:flex;align-items:center;gap:12px;text-align:${isAr ? 'right' : 'left'};">
            ${renderLogoHtml(inst, 62)}
            <div>
              <div style="font-size:16px;font-weight:800;color:#5C1224;">${esc(inst.nameAr)}</div>
              <div dir="ltr" style="font-size:12px;font-weight:700;color:#0369A1;margin-top:2px;">${esc(inst.nameFr)}</div>
            </div>
          </div>
          <div style="display:inline-flex;align-items:center;gap:8px;background:#FDF2F4;border:1.5px solid #F5B8C6;border-radius:999px;padding:6px 16px;font-size:12px;font-weight:800;color:#7A1C32;">
            ★ ${esc(isAr ? resolvedPeriodAr : resolvedPeriodFr)} • ${esc(schoolYearLabel)} ★
          </div>
        </div>

        <!-- العنوان والوسام واسم الطفل -->
        <div style="padding:4px 0;position:relative;z-index:1;">
          ${medalRibbonSvg}
          <div style="font-size:14.5px;font-weight:800;letter-spacing:${isAr ? '0' : '1.4px'};color:#0369A1;text-transform:uppercase;">
            ${esc(heading)}
          </div>
          <div style="margin:6px auto 0;display:inline-block;background:${esc(accent)};color:#ffffff;padding:8px 28px;border-radius:999px;font-size:23px;font-weight:800;box-shadow:0 4px 12px rgba(15,23,42,0.12);">
            ${esc(subHeading)}
          </div>

          <div style="margin-top:14px;font-size:13.5px;color:#475569;font-weight:600;">
            ${esc(presentedTo)}
          </div>
          <div style="margin-top:6px;font-size:33px;font-weight:900;color:#5C1224;letter-spacing:0.3px;">
            <span dir="auto">${esc(childName)}</span>
          </div>
          <div style="margin-top:5px;font-size:12.5px;font-weight:700;color:#0369A1;">
            ${esc(levelLine)}
          </div>

          <div style="margin:14px auto 0;max-width:790px;background:linear-gradient(180deg,#F8FAFC,#F0F9FF);border:1.5px solid #BAE6FD;border-radius:14px;padding:15px 22px;">
            <div style="font-size:15.5px;line-height:1.75;font-weight:700;color:#1E293B;">
              ${esc(bodyMessage)}
            </div>
            <div style="margin-top:7px;font-size:11.8px;font-weight:700;color:${esc(accent)};">
              ★ ${esc(reasonText)} ★
            </div>
          </div>
        </div>

        <!-- التذييل وتاريخ الإصدار والخاتم الرسمي والتوقيع -->
        <div style="display:flex;align-items:center;justify-content:space-between;border-top:1.5px dashed #CBD5E1;padding-top:10px;font-size:12px;color:#475569;position:relative;z-index:1;">
          <div style="text-align:${isAr ? 'right' : 'left'};">
            <div style="font-weight:800;color:#334155;">${esc(dateLabel)}</div>
            ${inst.address ? `<div style="font-size:11px;color:#64748B;margin-top:2px;">${esc(inst.address)}</div>` : ''}
          </div>
          <div style="display:flex;align-items:center;gap:14px;">
            ${renderOfficialStampHtml(inst, { size: 96, logoSrcOverride: params.monoLogoSrc })}
            <div style="text-align:center;min-width:150px;">
              <div style="font-weight:800;color:#5C1224;font-size:13px;">${esc(dirSigLabel)}</div>
              <div style="margin-top:22px;border-bottom:1.5px solid #94A3B8;width:140px;margin-left:auto;margin-right:auto;"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>`;
}

/**
 * تنزيل الشهادة التقديرية للطفل مباشرة بصيغة PDF (A4 عرضي) بالعربية أو الفرنسية.
 */
export async function downloadChildCertificatePdfDirect(params: {
  inst: InstitutionSettingsDto;
  childName: string;
  levelNameFr: string;
  classCode: string;
  schoolYearLabel: string;
  periodLabelAr: string;
  periodLabelFr: string;
  certificate: ChildCertificateDto;
  lang: 'ar' | 'fr';
}): Promise<boolean> {
  const [{ jsPDF }, html2canvasMod, monoLogoSrc] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
    toMonochromeLogoDataUrl(resolveOfficialLogoSrc(params.inst)),
  ]);
  const html2canvas = html2canvasMod.default;

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-14000px';
  host.style.top = '0';
  host.innerHTML = buildChildCertificateMarkup({ ...params, monoLogoSrc });
  document.body.appendChild(host);

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    const target = host.firstElementChild as HTMLElement;
    const canvas = await html2canvas(target, safeCanvasOpts('#FFFDF9'));
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pageW, pageH, undefined, 'NONE');
    const slug = params.childName
      .trim()
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .replace(/^_+|_+$/g, '') || 'Enfant';
    savePdfReliable(pdf, `Certificat_${params.certificate.code}_${slug}_${params.lang.toUpperCase()}.pdf`);
    return true;
  } finally {
    document.body.removeChild(host);
  }
}

/**
 * طباعة الشهادة التقديرية للطفل على ورق A4 عرضي (بالعربية أو الفرنسية).
 */
export function printChildCertificate(params: {
  inst: InstitutionSettingsDto;
  childName: string;
  levelNameFr: string;
  classCode: string;
  schoolYearLabel: string;
  periodLabelAr: string;
  periodLabelFr: string;
  certificate: ChildCertificateDto;
  lang: 'ar' | 'fr';
}): boolean {
  const markup = buildChildCertificateMarkup(params);
  const html = `<!doctype html>
<html lang="${params.lang}" dir="${params.lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
  <meta charset="utf-8" />
  <title>${esc(params.certificate.titleAr)} — ${esc(params.childName)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&family=Noto+Sans+Arabic:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 landscape; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #f8fafc; display: flex; flex-direction: column; align-items: center; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .bar { width: 100%; background: #7A1C32; color: #fff; padding: 10px 16px; display: flex; justify-content: space-between; align-items: center; font-family: "Noto Sans Arabic", Arial, sans-serif; font-size: 13px; }
    .bar button { background: #fff; color: #7A1C32; border: none; border-radius: 8px; padding: 6px 14px; font-weight: 700; cursor: pointer; }
    .wrap { padding: 16px; }
    @media print { .bar { display: none !important; } .wrap { padding: 0; } body { background: #fff; } }
  </style>
</head>
<body>
  <div class="bar">
    <span>${esc(params.certificate.titleAr)} — ${esc(params.childName)}</span>
    <button onclick="window.print()">طباعة / PDF</button>
  </div>
  <div class="wrap">${markup}</div>
</body>
</html>`;
  return openPrintHtml(html);
}

/**
 * تنزيل بطاقات دخول أولياء الأمور (الأطفال) مباشرة بصيغة PDF A4 قابلة للقصّ (8 بطاقات في كل صفحة)
 * دون نوافذ منبثقة ودون إعادة تعيين كلمات المرور الدائمة.
 */
export async function downloadParentCredentialsPdfDirect(
  inst: InstitutionSettingsDto,
  credentials: GeneratedCredentialDto[],
  filename = 'بطاقات_دخول_أولياء_الأمور.pdf'
): Promise<boolean> {
  if (!credentials || credentials.length === 0) return false;
  const [{ jsPDF }, html2canvasMod] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const html2canvas = html2canvasMod.default;

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const cardsPerPage = 6; // شبكتان × 3 صفوف واسعة وواضحة جداً على ورق A4
  const totalPages = Math.ceil(credentials.length / cardsPerPage);
  const qrSvg = renderQrCodeImgHtml(OFFICIAL_PORTAL_URL, 74);

  const host = document.createElement('div');
  host.setAttribute('dir', 'rtl');
  host.style.position = 'fixed';
  host.style.left = '-14000px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.minHeight = '1122px';
  host.style.background = '#ffffff';
  host.style.color = '#14161D';
  host.style.padding = '26px 28px';
  host.style.boxSizing = 'border-box';
  host.style.fontFamily = "'Noto Sans Arabic','Cairo','Segoe UI',Tahoma,Arial,sans-serif";
  document.body.appendChild(host);

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
      const slice = credentials.slice(
        pageIdx * cardsPerPage,
        (pageIdx + 1) * cardsPerPage
      );

      const cardsHtml = slice
        .map(
          (c) => `<div style="border:1.8px dashed #7A1C32;border-radius:14px;padding:15px 17px;background:#ffffff;display:flex;flex-direction:column;justify-content:space-between;min-height:298px;box-sizing:border-box;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:2px solid #E4D4B7;padding-bottom:9px;margin-bottom:10px;">
              <div style="display:flex;align-items:center;gap:9px;">
                ${renderLogoHtml(inst, 40)}
                <div>
                  <div style="font-weight:900;font-size:12.5px;color:#5C1224;line-height:1.3;">${esc(inst.nameAr)}</div>
                  <div dir="ltr" style="font-size:9.5px;color:#8F641B;font-weight:700;text-align:right;">${esc(inst.nameFr)}</div>
                </div>
              </div>
              <span style="background:#FAF6EE;border:1px solid #E4D4B7;color:#5C1224;font-family:Consolas,monospace;font-weight:900;font-size:12px;padding:3px 9px;border-radius:7px;">${esc(c.classCode)}</span>
            </div>

            <div style="font-size:13px;line-height:1.65;">
              <div style="margin-bottom:2px;"><span style="color:#475569;font-size:11.5px;font-weight:700;">الطفل(ة):</span> <strong style="color:#14161D;font-size:14px;font-weight:900;">${esc(c.childName)}</strong></div>
              <div style="font-size:11.5px;color:#334155;"><strong>المستوى:</strong> <span dir="ltr" style="font-weight:700;">${esc(c.levelNameFr)}</span> — <strong>القسم:</strong> <span dir="ltr" style="font-weight:700;">${esc(c.classCode)}</span></div>
              <div style="margin-top:10px;background:#FAF6EE;border:1.5px solid #E4D4B7;border-radius:10px;padding:10px 12px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <span style="font-size:11.5px;font-weight:700;color:#334155;">اسم المستخدم (Identifiant):</span>
                  <strong dir="ltr" style="font-family:Consolas,monospace;font-size:14.5px;font-weight:900;color:#14161D;">${esc(c.username)}</strong>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:7px;border-top:1px dashed #D2B887;padding-top:7px;">
                  <span style="font-size:11.5px;font-weight:700;color:#334155;">كلمة المرور (Mot de passe):</span>
                  ${
                    c.temporaryPassword
                      ? `<strong dir="ltr" style="font-family:Consolas,monospace;font-size:18px;font-weight:900;letter-spacing:2px;color:#7A1C32;">${esc(c.temporaryPassword)}</strong>`
                      : `<span style="font-size:10.5px;font-weight:700;color:#64748b;">محفوظة ومشفّرة</span>`
                  }
                </div>
              </div>
            </div>

            <div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid #F1EAE0;padding-top:8px;">
              <div style="font-size:9.8px;color:#334155;line-height:1.5;">
                <div style="font-weight:800;color:#5C1224;">امسح رمز QR لفتح التطبيق مباشرة:</div>
                <div dir="ltr" style="font-family:Consolas,monospace;font-size:9px;font-weight:700;color:#1E3A8A;margin-top:2px;">sanabel-prescolair-app.vercel.app</div>
              </div>
              ${qrSvg ? `<div style="flex-shrink:0;">${qrSvg}</div>` : ''}
            </div>
          </div>`
        )
        .join('');

      host.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2.5px solid #7A1C32;padding-bottom:9px;margin-bottom:16px;">
          <div>
            <div style="font-weight:900;font-size:15px;color:#5C1224;">بطاقات دخول أولياء الأمور القابلة للقصّ (${credentials.length} بطاقة)</div>
            <div style="font-size:10.5px;color:#8F641B;font-weight:700;">${esc(inst.nameAr)} — ${esc(inst.nameFr)}</div>
          </div>
          <div dir="ltr" style="font-size:12px;font-weight:800;color:#14161D;background:#FAF6EE;border:1px solid #E4D4B7;padding:3px 10px;border-radius:8px;">Page ${pageIdx + 1} / ${totalPages}</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
          ${cardsHtml}
        </div>
      `;

      const canvas = await html2canvas(host, safeCanvasOpts('#ffffff'));
      if (pageIdx > 0) pdf.addPage();
      const imgH = (canvas.height * pageWidth) / canvas.width;
      pdf.addImage(
        canvas.toDataURL('image/png'),
        'PNG',
        0,
        0,
        pageWidth,
        Math.min(pageHeight, imgH),
        undefined,
        'NONE'
      );
    }

    savePdfReliable(pdf, filename);
    return true;
  } finally {
    document.body.removeChild(host);
  }
}

export interface ClassComparisonPdfRow {
  classCode: string;
  levelCode: string;
  levelNameFr: string;
  childrenCount: number;
  completedForms: number;
  sentForms: number;
  completionPercent: number;
  acquiredPercent: number;
  inProgressPercent: number;
  notAcquiredPercent: number;
  evaluatedSkills: number;
}

/**
 * تنزيل تقرير مقارنة الأقسام والمستويات بصيغة PDF A4 مباشرة مع الخاتم الرسمي.
 */
export async function downloadClassesComparisonPdfDirect(
  inst: InstitutionSettingsDto,
  schoolYearLabel: string,
  periodLabel: string,
  rows: ClassComparisonPdfRow[],
  filename = 'Sanabel_Comparaison_Classes.pdf'
): Promise<boolean> {
  if (rows.length === 0) return false;
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const logoSrc = resolveOfficialLogoSrc(inst);
  const monoLogo = await toMonochromeLogoDataUrl(logoSrc);
  const todayStr = new Date().toLocaleDateString('fr-MA');

  const totalChildren = rows.reduce((s, r) => s + r.childrenCount, 0);
  const totalCompleted = rows.reduce((s, r) => s + r.completedForms, 0);
  const totalSent = rows.reduce((s, r) => s + r.sentForms, 0);
  const avgCompletion =
    rows.length > 0
      ? Math.round(rows.reduce((s, r) => s + r.completionPercent, 0) / rows.length)
      : 0;
  const evaluatedRows = rows.filter((r) => r.evaluatedSkills > 0);
  const avgMastery =
    evaluatedRows.length > 0
      ? Math.round(
          evaluatedRows.reduce((s, r) => s + r.acquiredPercent, 0) / evaluatedRows.length
        )
      : 0;

  const tableRowsHtml = rows
    .map(
      (r, idx) => `<tr style="background:${idx % 2 === 0 ? '#ffffff' : '#FAF7F8'};">
        <td style="padding:8px 10px;border:1px solid #e2e8f0;font-weight:800;color:#5C1224;" dir="ltr">${esc(r.classCode)}</td>
        <td style="padding:8px 10px;border:1px solid #e2e8f0;color:#334155;" dir="ltr">${esc(r.levelNameFr || r.levelCode)}</td>
        <td style="padding:8px 10px;border:1px solid #e2e8f0;text-align:center;font-weight:700;">${r.childrenCount}</td>
        <td style="padding:8px 10px;border:1px solid #e2e8f0;text-align:center;">${r.completedForms} / ${r.childrenCount}</td>
        <td style="padding:8px 10px;border:1px solid #e2e8f0;text-align:center;">${r.sentForms}</td>
        <td style="padding:8px 10px;border:1px solid #e2e8f0;text-align:center;font-weight:800;color:${r.completionPercent >= 80 ? '#15803d' : r.completionPercent >= 40 ? '#b45309' : '#64748b'};">${r.completionPercent}%</td>
        <td style="padding:8px 10px;border:1px solid #e2e8f0;text-align:center;font-weight:800;color:${r.evaluatedSkills === 0 ? '#94a3b8' : r.acquiredPercent >= 70 ? '#15803d' : r.acquiredPercent >= 45 ? '#b45309' : '#b91c1c'};">${r.evaluatedSkills > 0 ? `${r.acquiredPercent}%` : '—'}</td>
        <td style="padding:8px 10px;border:1px solid #e2e8f0;text-align:center;color:#c2410c;">${r.evaluatedSkills > 0 ? `${r.inProgressPercent}%` : '—'}</td>
        <td style="padding:8px 10px;border:1px solid #e2e8f0;text-align:center;color:#b91c1c;">${r.evaluatedSkills > 0 ? `${r.notAcquiredPercent}%` : '—'}</td>
      </tr>`
    )
    .join('');

  const host = document.createElement('div');
  host.setAttribute('dir', 'rtl');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.background = '#ffffff';
  host.style.padding = '26px 28px';
  host.style.fontFamily = '"Noto Sans Arabic", Tahoma, Arial, sans-serif';
  host.style.color = '#0f172a';
  host.style.boxSizing = 'border-box';
  document.body.appendChild(host);

  try {
    host.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2.5px solid #7A1C32;padding-bottom:12px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderLogoHtml(inst, 54)}
          <div>
            <div style="font-size:16px;font-weight:800;color:#5C1224;">${esc(inst.nameAr)}</div>
            <div dir="ltr" style="font-size:11px;font-weight:700;color:#0369A1;text-align:right;">${esc(inst.nameFr)}</div>
            <div style="font-size:10px;color:#64748b;">${esc(inst.address || '')}</div>
          </div>
        </div>
        <div style="text-align:left;font-size:11px;color:#475569;">
          <div><strong>السنة الدراسية:</strong> <span dir="ltr">${esc(schoolYearLabel)}</span></div>
          <div><strong>الدورة:</strong> ${esc(periodLabel)}</div>
          <div><strong>تاريخ الإصدار:</strong> <span dir="ltr">${esc(todayStr)}</span></div>
        </div>
      </div>

      <div style="background:#FDF2F5;border:1.5px solid #F5B8C6;border-radius:12px;padding:12px 16px;margin-bottom:16px;text-align:center;">
        <div style="font-size:16px;font-weight:800;color:#5C1224;">تقرير مقارنة إنجاز وإتقان الأقسام والمستويات</div>
        <div dir="ltr" style="font-size:11px;font-weight:600;color:#7A1C32;margin-top:2px;">Rapport comparatif d'avancement et de maîtrise par classe</div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px;">
        <div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px;text-align:center;background:#f8fafc;">
          <div style="font-size:10px;color:#64748b;">مجموع الأطفال</div>
          <div style="font-size:18px;font-weight:800;color:#5C1224;">${totalChildren}</div>
        </div>
        <div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px;text-align:center;background:#f0fdf4;">
          <div style="font-size:10px;color:#15803d;">الاستمارات المكتملة</div>
          <div style="font-size:18px;font-weight:800;color:#15803d;">${totalCompleted}</div>
        </div>
        <div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px;text-align:center;background:#f0f9ff;">
          <div style="font-size:10px;color:#0369A1;">متوسط الإنجاز</div>
          <div style="font-size:18px;font-weight:800;color:#0369A1;">${avgCompletion}%</div>
        </div>
        <div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px;text-align:center;background:#fffbeb;">
          <div style="font-size:10px;color:#b45309;">متوسط الإتقان (مكتسب)</div>
          <div style="font-size:18px;font-weight:800;color:#b45309;">${evaluatedRows.length > 0 ? `${avgMastery}%` : '—'}</div>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:11px;">
        <thead>
          <tr style="background:#5C1224;color:#ffffff;">
            <th style="padding:8px 10px;border:1px solid #5C1224;text-align:right;">القسم</th>
            <th style="padding:8px 10px;border:1px solid #5C1224;text-align:right;">المستوى</th>
            <th style="padding:8px 10px;border:1px solid #5C1224;text-align:center;">الأطفال</th>
            <th style="padding:8px 10px;border:1px solid #5C1224;text-align:center;">المكتملة</th>
            <th style="padding:8px 10px;border:1px solid #5C1224;text-align:center;">المرسلة</th>
            <th style="padding:8px 10px;border:1px solid #5C1224;text-align:center;">نسبة الإنجاز</th>
            <th style="padding:8px 10px;border:1px solid #5C1224;text-align:center;">مكتسب</th>
            <th style="padding:8px 10px;border:1px solid #5C1224;text-align:center;">في طور</th>
            <th style="padding:8px 10px;border:1px solid #5C1224;text-align:center;">غير مكتسب</th>
          </tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>

      <div style="margin-top:22px;display:flex;justify-content:space-between;align-items:flex-end;border-top:1px solid #e2e8f0;padding-top:12px;">
        <div style="font-size:10px;color:#64748b;line-height:1.6;">
          <div><strong>إجمالي الاستمارات المرسلة لأولياء الأمور:</strong> ${totalSent}</div>
          <div>وثيقة إدارية رسمية صادرة عن نظام التقييم التربوي — ${esc(inst.nameAr)}</div>
        </div>
        <div style="text-align:center;">
          ${renderOfficialStampHtml(inst, { size: 108, logoSrcOverride: monoLogo })}
        </div>
      </div>
    `;

    const canvas = await html2canvas(host, safeCanvasOpts('#ffffff'));
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgH = (canvas.height * pageWidth) / canvas.width;
    pdf.addImage(
      canvas.toDataURL('image/png'),
      'PNG',
      0,
      0,
      pageWidth,
      Math.min(pageHeight, imgH),
      undefined,
      'FAST'
    );
    savePdfReliable(pdf, filename);
    return true;
  } finally {
    document.body.removeChild(host);
  }
}

/**
 * تنزيل «جواز مهارات السنابل» (Passeport des Compétences) — وثيقة تذكارية فاخرة A4 للطفل وولي الأمر.
 */
export async function downloadChildSkillsPassportPdfDirect(
  report: ParentPortalResponse
): Promise<boolean> {
  const child = report.selectedChild;
  if (!child) return false;
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const inst = report.institution;
  const logoSrc = resolveOfficialLogoSrc(inst);
  const monoLogo = await toMonochromeLogoDataUrl(logoSrc);
  const todayStr = new Date().toLocaleDateString('fr-MA');
  const selectedPeriod = report.periods.find((p) => p.id === report.selectedPeriodId);
  const axes = report.pedagogicalInsights?.radarAxes ?? [];
  const isOfficiallyValidated = report.sections.some((s) =>
    ['validated', 'sent_to_parent', 'viewed_by_parent'].includes(s.validationStatus || '')
  );

  const starCardsHtml = axes
    .map((ax) => {
      const pct = ax.percent;
      const tier =
        pct === null
          ? {
              badge: 'قيد التقييم',
              badgeFr: 'À évaluer',
              star: '☆',
              bg: '#FAF7F0',
              border: '#E4D4B7',
              color: '#64748b',
            }
          : pct >= 75
            ? {
                badge: 'نجمة ذهبية متقنة',
                badgeFr: 'Étoile d’or',
                star: '★★★',
                bg: '#ECFDF5',
                border: '#6EE7B7',
                color: '#047857',
              }
            : pct >= 40
              ? {
                  badge: 'نجمة في تقدّم جميل',
                  badgeFr: 'En belle progression',
                  star: '★★☆',
                  bg: '#FBF4E4',
                  border: '#E8C97E',
                  color: '#8F641B',
                }
              : {
                  badge: 'خطوة نحو النجاح',
                  badgeFr: 'En chemin',
                  star: '★☆☆',
                  bg: '#FDF2F4',
                  border: '#F7D7DF',
                  color: '#7A1C32',
                };
      return `<div style="border:1.5px solid ${tier.border};background:${tier.bg};border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;justify-content:space-between;min-height:92px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
          <div style="font-size:11px;font-weight:800;color:#14161D;line-height:1.35;">${esc(ax.shortLabelAr)}</div>
          <div style="font-size:15px;letter-spacing:1px;color:${tier.color};flex-shrink:0;">${tier.star}</div>
        </div>
        <div dir="ltr" style="font-size:9px;color:#475569;margin-top:2px;">${esc(ax.shortLabelFr)}</div>
        <div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;border-top:1px dashed ${tier.border};padding-top:5px;">
          <span style="font-size:9.5px;font-weight:800;color:${tier.color};">${tier.badge}</span>
          <span style="font-size:10px;font-weight:800;color:#14161D;">${pct === null ? '—' : `${pct}%`}</span>
        </div>
      </div>`;
    })
    .join('');

  const host = document.createElement('div');
  host.setAttribute('dir', 'rtl');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.minHeight = '1122px';
  host.style.background = '#FAF7F0';
  host.style.padding = '28px';
  host.style.fontFamily = '"Noto Sans Arabic", Tahoma, Arial, sans-serif';
  host.style.color = '#14161D';
  host.style.boxSizing = 'border-box';
  document.body.appendChild(host);

  try {
    host.innerHTML = `
      <div style="border:3px double #B8862D;border-radius:18px;background:#ffffff;padding:26px 28px;min-height:1060px;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #7A1C32;padding-bottom:14px;margin-bottom:18px;">
            <div style="display:flex;align-items:center;gap:12px;">
              ${renderLogoHtml(inst, 58)}
              <div>
                <div style="font-size:16px;font-weight:800;color:#5C1224;">${esc(inst.nameAr)}</div>
                <div dir="ltr" style="font-size:11px;font-weight:700;color:#8F641B;text-align:right;">${esc(inst.nameFr)}</div>
              </div>
            </div>
            <div style="text-align:left;font-size:11px;color:#475569;">
              <div><strong>السنة:</strong> <span dir="ltr">${esc(report.activeSchoolYear.label)}</span></div>
              <div><strong>الفترة:</strong> ${esc(selectedPeriod?.nameAr || selectedPeriod?.nameFr || '')}</div>
              <div><strong>التاريخ:</strong> <span dir="ltr">${esc(todayStr)}</span></div>
            </div>
          </div>

          <div style="background:linear-gradient(270deg,#7A1C32,#4C1D95,#14161D);color:#FAF7F0;border-radius:14px;padding:16px 20px;text-align:center;margin-bottom:18px;">
            <div style="font-size:11px;font-weight:700;color:#E8C97E;letter-spacing:1px;">✦ وثيقة تذكارية تربوية ✦</div>
            <div style="font-size:22px;font-weight:900;margin-top:4px;">جواز مهارات السنابل</div>
            <div dir="ltr" style="font-size:12px;font-weight:600;color:#FBF4E4;margin-top:2px;">Passeport des Compétences — Institution Al-Sanabel</div>
          </div>

          <div style="border:1.5px solid #E4D4B7;background:#FAF6EE;border-radius:12px;padding:12px 16px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:10.5px;color:#8F641B;font-weight:700;">حامل(ة) الجواز — Titulaire du Passeport</div>
              <div style="font-size:18px;font-weight:900;color:#5C1224;margin-top:2px;">${esc(child.fullName)}</div>
            </div>
            <div style="text-align:left;">
              <div style="font-size:11px;font-weight:800;color:#14161D;" dir="ltr">${esc(child.levelNameFr)}</div>
              <div style="font-size:11px;font-weight:800;color:#5B21B6;margin-top:2px;" dir="ltr">Classe : ${esc(child.classCode)}</div>
            </div>
          </div>

          <div style="font-size:12px;font-weight:800;color:#5C1224;margin-bottom:10px;">
            أختام النجوم في المجالات التربوية الثمانية (Les 8 domaines pédagogiques):
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:11px;">
            ${starCardsHtml}
          </div>
        </div>

        <div style="margin-top:20px;border-top:1.5px solid #E4D4B7;padding-top:14px;display:flex;justify-content:space-between;align-items:center;gap:14px;">
          <div style="flex:1;font-size:11px;line-height:1.7;color:#334155;">
            <div style="font-weight:800;color:#7A1C32;font-size:12.5px;">كل خطوة صغيرة تصنع بطلاً كبيراً!</div>
            <div>نفتخر في مؤسسة السنابل بتقدم طفلكم ومجهوداته اليومية الجميلة. واصلوا تشجيعه ومرافقته بحبّ واهتمام.</div>
            <div dir="ltr" style="font-size:10px;color:#64748b;margin-top:2px;">Chaque petit pas construit un grand avenir. Bravo pour ces beaux progrès !</div>
          </div>
          <div style="flex-shrink:0;">
            ${isOfficiallyValidated ? renderOfficialStampHtml(inst, { size: 106, logoSrcOverride: monoLogo }) : ''}
          </div>
        </div>
      </div>
    `;

    const canvas = await html2canvas(host, safeCanvasOpts('#FAF7F0'));
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgH = (canvas.height * pageWidth) / canvas.width;
    pdf.addImage(
      canvas.toDataURL('image/png'),
      'PNG',
      0,
      0,
      pageWidth,
      Math.min(pageHeight, imgH),
      undefined,
      'FAST'
    );
    const safeName = child.fullName.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_');
    savePdfReliable(pdf, `Passeport_Competences_${safeName}.pdf`);
    return true;
  } finally {
    document.body.removeChild(host);
  }
}

export interface HonorBoardStarItem {
  childName: string;
  specialty: string;
  percent: number;
  titleAr: string;
}

/**
 * تنزيل «لوحة الشرف والتألق» للقسم بصيغة PDF A4 جاهزة للطباعة والتعليق مع الخاتم الرسمي.
 */
export async function downloadClassHonorBoardPdfDirect(
  inst: InstitutionSettingsDto,
  classCode: string,
  levelNameFr: string,
  schoolYearLabel: string,
  periodLabel: string,
  stars: HonorBoardStarItem[]
): Promise<boolean> {
  if (stars.length === 0) return false;
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const logoSrc = resolveOfficialLogoSrc(inst);
  const monoLogo = await toMonochromeLogoDataUrl(logoSrc);
  const todayStr = new Date().toLocaleDateString('fr-MA');

  const itemsHtml = stars
    .map(
      (s, i) => `<div style="border:1.5px solid #E4D4B7;background:${i % 2 === 0 ? '#FFFFFF' : '#FAF6EE'};border-radius:12px;padding:11px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:32px;height:32px;border-radius:999px;background:linear-gradient(135deg,#B8862D,#E8C97E);color:#14161D;font-weight:900;font-size:14px;display:flex;align-items:center;justify-content:center;">★</div>
          <div>
            <div style="font-size:13px;font-weight:900;color:#5C1224;">${esc(s.childName)}</div>
            <div style="font-size:10.5px;font-weight:700;color:#5B21B6;">${esc(s.titleAr)} • <span dir="ltr">${esc(s.specialty)}</span></div>
          </div>
        </div>
        <div style="background:#ECFDF5;border:1px solid #6EE7B7;color:#047857;font-weight:900;font-size:12px;padding:4px 10px;border-radius:999px;">
          ${s.percent}%
        </div>
      </div>`
    )
    .join('');

  const host = document.createElement('div');
  host.setAttribute('dir', 'rtl');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.minHeight = '1122px';
  host.style.background = '#FAF7F0';
  host.style.padding = '28px';
  host.style.fontFamily = '"Noto Sans Arabic", Tahoma, Arial, sans-serif';
  host.style.color = '#14161D';
  host.style.boxSizing = 'border-box';
  document.body.appendChild(host);

  try {
    host.innerHTML = `
      <div style="border:3px double #B8862D;border-radius:18px;background:#ffffff;padding:26px 28px;min-height:1060px;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #7A1C32;padding-bottom:14px;margin-bottom:18px;">
            <div style="display:flex;align-items:center;gap:12px;">
              ${renderLogoHtml(inst, 58)}
              <div>
                <div style="font-size:16px;font-weight:800;color:#5C1224;">${esc(inst.nameAr)}</div>
                <div dir="ltr" style="font-size:11px;font-weight:700;color:#8F641B;text-align:right;">${esc(inst.nameFr)}</div>
              </div>
            </div>
            <div style="text-align:left;font-size:11px;color:#475569;">
              <div><strong>القسم:</strong> <span dir="ltr">${esc(classCode)}</span> (${esc(levelNameFr)})</div>
              <div><strong>السنة:</strong> <span dir="ltr">${esc(schoolYearLabel)}</span> • ${esc(periodLabel)}</div>
              <div><strong>التاريخ:</strong> <span dir="ltr">${esc(todayStr)}</span></div>
            </div>
          </div>

          <div style="background:linear-gradient(270deg,#7A1C32,#5C1224,#14161D);color:#FAF7F0;border-radius:14px;padding:16px 20px;text-align:center;margin-bottom:18px;">
            <div style="font-size:11px;font-weight:700;color:#E8C97E;">✦ تكريم التميّز والاجتهاد ✦</div>
            <div style="font-size:22px;font-weight:900;margin-top:4px;">لوحة الشرف والتألق — القسم <span dir="ltr">${esc(classCode)}</span></div>
            <div dir="ltr" style="font-size:12px;color:#FBF4E4;margin-top:2px;">Tableau d'Honneur et d'Excellence</div>
          </div>

          <div style="display:grid;grid-template-columns:1fr;gap:10px;">
            ${itemsHtml}
          </div>
        </div>

        <div style="margin-top:20px;border-top:1.5px solid #E4D4B7;padding-top:12px;display:flex;justify-content:space-between;align-items:center;">
          <div style="font-size:11px;color:#475569;">
            هنيئاً لجميع أطفالنا المتألقين في ${esc(inst.nameAr)} — نحو مزيد من التميز والنجاح.
          </div>
          ${renderOfficialStampHtml(inst, { size: 104, logoSrcOverride: monoLogo })}
        </div>
      </div>
    `;

    const canvas = await html2canvas(host, safeCanvasOpts('#FAF7F0'));
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgH = (canvas.height * pageWidth) / canvas.width;
    pdf.addImage(
      canvas.toDataURL('image/png'),
      'PNG',
      0,
      0,
      pageWidth,
      Math.min(pageHeight, imgH),
      undefined,
      'FAST'
    );
    savePdfReliable(pdf, `Tableau_Honneur_${classCode}.pdf`);
    return true;
  } finally {
    document.body.removeChild(host);
  }
}

/**
 * تنزيل «بطاقة الاجتماع الفردي مع ولي الأمر» (Fiche d'Entretien Parent — PDF A4 من صفحة واحدة).
 */
export async function downloadParentMeetingSheetPdfDirect(
  report: ParentPortalResponse
): Promise<boolean> {
  const child = report.selectedChild;
  if (!child) return false;
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const inst = report.institution;
  const logoSrc = resolveOfficialLogoSrc(inst);
  const monoLogo = await toMonochromeLogoDataUrl(logoSrc);
  const todayStr = new Date().toLocaleDateString('fr-MA');
  const selectedPeriod = report.periods.find((p) => p.id === report.selectedPeriodId);
  const sum = report.generalSummary;
  const strengths = (sum?.progressingDomains ?? []).slice(0, 4);
  const supportAreas = (sum?.domainsNeedingSupport ?? []).slice(0, 4);

  const host = document.createElement('div');
  host.setAttribute('dir', 'rtl');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.minHeight = '1122px';
  host.style.background = '#ffffff';
  host.style.padding = '28px 30px';
  host.style.fontFamily = '"Noto Sans Arabic", Tahoma, Arial, sans-serif';
  host.style.color = '#14161D';
  host.style.boxSizing = 'border-box';
  document.body.appendChild(host);

  try {
    host.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2.5px solid #7A1C32;padding-bottom:12px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${renderLogoHtml(inst, 54)}
          <div>
            <div style="font-size:16px;font-weight:900;color:#5C1224;">${esc(inst.nameAr)}</div>
            <div dir="ltr" style="font-size:11px;font-weight:700;color:#8F641B;text-align:right;">${esc(inst.nameFr)}</div>
          </div>
        </div>
        <div style="text-align:left;font-size:11px;color:#334155;">
          <div><strong>السنة الدراسية:</strong> <span dir="ltr">${esc(report.activeSchoolYear.label)}</span></div>
          <div><strong>الفترة:</strong> ${esc(selectedPeriod?.nameAr || selectedPeriod?.nameFr || '')}</div>
          <div><strong>تاريخ اللقاء:</strong> <span dir="ltr">${esc(todayStr)}</span></div>
        </div>
      </div>

      <div style="background:#FAF6EE;border:1.5px solid #E4D4B7;border-radius:12px;padding:12px 16px;margin-bottom:16px;text-align:center;">
        <div style="font-size:17px;font-weight:900;color:#5C1224;">بطاقة الاجتماع الفردي مع ولي الأمر</div>
        <div dir="ltr" style="font-size:11px;font-weight:700;color:#8F641B;margin-top:2px;">Fiche d'Entretien Individuel avec les Parents</div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;border:1px solid #E4D4B7;border-radius:10px;padding:12px 14px;margin-bottom:16px;font-size:12px;">
        <div><strong>الاسم الكامل للطفل(ة):</strong> <span style="color:#5C1224;font-weight:900;">${esc(child.fullName)}</span></div>
        <div><strong>المستوى والقسم:</strong> <span dir="ltr" style="font-weight:800;">${esc(child.levelNameFr)} — ${esc(child.classCode)}</span></div>
        <div><strong>نسبة التقدم الإجمالية:</strong> <strong style="color:#047857;">${sum?.totalEvaluatedSkills ? `${sum.overallProgressPercent}%` : '—'}</strong></div>
        <div><strong>ملخص المهارات:</strong> مكتسب (${sum?.acquiredCount ?? 0}) • في طور (${sum?.inProgressCount ?? 0}) • غير مكتسب (${sum?.notAcquiredCount ?? 0})</div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;">
        <div style="border:1.5px solid #6EE7B7;background:#ECFDF5;border-radius:10px;padding:12px;">
          <div style="font-size:12.5px;font-weight:900;color:#047857;margin-bottom:6px;">★ أبرز نقاط القوة والتميز</div>
          <ul style="margin:0;padding-right:18px;font-size:11.5px;line-height:1.7;color:#14161D;">
            ${
              strengths.length > 0
                ? strengths.map((d) => `<li>${esc(d.titleAr)} (${d.acquiredCount}/${d.evaluatedCount})</li>`).join('')
                : '<li>يُظهر الطفل تفاعلاً إيجابياً ومجهودات مشجعة في القسم.</li>'
            }
          </ul>
        </div>
        <div style="border:1.5px solid #E8C97E;background:#FBF4E4;border-radius:10px;padding:12px;">
          <div style="font-size:12.5px;font-weight:900;color:#8F641B;margin-bottom:6px;">✦ مجالات المواكبة والدعم المشترك</div>
          <ul style="margin:0;padding-right:18px;font-size:11.5px;line-height:1.7;color:#14161D;">
            ${
              supportAreas.length > 0
                ? supportAreas.map((d) => `<li>${esc(d.titleAr)}</li>`).join('')
                : '<li>مواصلة التشجيع اليومي وتعزيز الاستقلالية في البيت.</li>'
            }
          </ul>
        </div>
      </div>

      <div style="margin-bottom:18px;">
        <div style="font-size:13px;font-weight:900;color:#5C1224;margin-bottom:8px;">خطة الاتفاق التربوي المشترك بين المؤسسة والأسرة:</div>
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <thead>
            <tr style="background:#5C1224;color:#ffffff;">
              <th style="padding:8px 10px;border:1px solid #5C1224;width:28%;">المحور</th>
              <th style="padding:8px 10px;border:1px solid #5C1224;">الإجراءات المتفق عليها أثناء الاجتماع</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding:14px 10px;border:1px solid #E4D4B7;font-weight:800;background:#FAF6EE;">التزام المؤسسة والمربيات</td>
              <td style="padding:14px 10px;border:1px solid #E4D4B7;height:58px;"></td>
            </tr>
            <tr>
              <td style="padding:14px 10px;border:1px solid #E4D4B7;font-weight:800;background:#FAF6EE;">مواكبة الأسرة في البيت</td>
              <td style="padding:14px 10px;border:1px solid #E4D4B7;height:58px;"></td>
            </tr>
            <tr>
              <td style="padding:14px 10px;border:1px solid #E4D4B7;font-weight:800;background:#FAF6EE;">ملاحظات ولي الأمر وموعد التتبع</td>
              <td style="padding:14px 10px;border:1px solid #E4D4B7;height:58px;"></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style="margin-top:26px;display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:end;border-top:1.5px solid #E4D4B7;padding-top:16px;">
        <div style="text-align:center;">
          <div style="font-size:12px;font-weight:800;color:#14161D;">توقيع ولي الأمر</div>
          <div style="font-size:10px;color:#64748b;" dir="ltr">Signature du parent / tuteur</div>
          <div style="margin-top:46px;border-bottom:1px dashed #94a3b8;width:75%;margin-left:auto;margin-right:auto;"></div>
        </div>
        <div style="text-align:center;">
          <div style="font-size:12px;font-weight:800;color:#5C1224;margin-bottom:6px;">توقيع وخاتم إدارة المؤسسة</div>
          ${renderOfficialStampHtml(inst, { size: 96, logoSrcOverride: monoLogo })}
        </div>
      </div>
    `;

    const canvas = await html2canvas(host, safeCanvasOpts('#ffffff'));
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgH = (canvas.height * pageWidth) / canvas.width;
    pdf.addImage(
      canvas.toDataURL('image/png'),
      'PNG',
      0,
      0,
      pageWidth,
      Math.min(pageHeight, imgH),
      undefined,
      'NONE'
    );
    const safeName = child.fullName.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_');
    savePdfReliable(pdf, `Fiche_Entretien_Parent_${safeName}.pdf`);
    return true;
  } finally {
    document.body.removeChild(host);
  }
}

/**
 * تنزيل الجذاذة التربوية وفق الإطار المنهاجي للتعليم الأولي بالمغرب بصيغة PDF A4 (300 DPI).
 */
export async function downloadLessonPlanPdfDirect(
  inst: InstitutionSettingsDto,
  plan: LessonPlanDto
): Promise<boolean> {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const logoSrc = resolveOfficialLogoSrc(inst);
  const monoLogo = await toMonochromeLogoDataUrl(logoSrc);
  const combinedText = `${plan.activityTitle || ''} ${plan.phaseObservation || ''} ${plan.phasePractice || ''} ${plan.objectives || ''}`;
  const arabicChars = (combinedText.match(/[\u0600-\u06FF]/g) || []).length;
  const latinChars = (combinedText.match(/[A-Za-z]/g) || []).length;
  const isFr = plan.specialty === 'Français' && latinChars > arabicChars;
  const dirAttr = isFr ? 'ltr' : 'rtl';
  const alignStart = isFr ? 'left' : 'right';
  const todayStr = new Date(plan.updatedAt || Date.now()).toLocaleDateString('fr-MA');

  const host = document.createElement('div');
  host.setAttribute('dir', dirAttr);
  host.style.direction = dirAttr;
  host.style.textAlign = alignStart;
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.minHeight = '1122px';
  host.style.background = '#ffffff';
  host.style.padding = '24px 26px';
  host.style.fontFamily = '"Cairo", "Noto Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif';
  host.style.letterSpacing = '0';
  host.style.color = '#111827';
  host.style.boxSizing = 'border-box';
  document.body.appendChild(host);

  const nl2br = (txt: string) => esc(txt || '—').replace(/\n/g, '<br/>');

  try {
    host.innerHTML = `
      <div dir="${dirAttr}" style="direction:${dirAttr};text-align:${alignStart};border:2px solid #7A1C32;border-radius:14px;padding:18px 20px;background:#ffffff;letter-spacing:0;">
        <!-- شريط علوي ملكي نظيف -->
        <table style="width:100%;border-collapse:collapse;margin-bottom:14px;height:5px;">
          <tr>
            <td style="background:#7A1C32;width:40%;height:5px;padding:0;"></td>
            <td style="background:#B8862D;width:25%;height:5px;padding:0;"></td>
            <td style="background:#5B21B6;width:20%;height:5px;padding:0;"></td>
            <td style="background:#047857;width:15%;height:5px;padding:0;"></td>
          </tr>
        </table>

        <!-- الترويسة الرسمية -->
        <table dir="${dirAttr}" style="width:100%;border-collapse:collapse;border-bottom:2px solid #7A1C32;margin-bottom:14px;">
          <tr>
            <td style="padding:0 0 12px 0;vertical-align:middle;width:62%;">
              <table dir="${dirAttr}" style="border-collapse:collapse;">
                <tr>
                  <td style="vertical-align:middle;padding-${isFr ? 'right' : 'left'}:12px;">
                    ${renderLogoHtml(inst, 58)}
                  </td>
                  <td style="vertical-align:middle;text-align:${alignStart};">
                    <div style="font-size:16px;font-weight:800;color:#5C1224;line-height:1.4;">${esc(inst.nameAr)}</div>
                    <div dir="ltr" style="direction:ltr;unicode-bidi:isolate;font-size:11px;font-weight:700;color:#8F641B;margin-top:2px;text-align:${alignStart};">${esc(inst.nameFr)}</div>
                    <div style="font-size:10.5px;font-weight:600;color:#475569;margin-top:2px;">${isFr ? 'Cadre Curriculaire National du Préscolaire — Maroc' : 'الإطار المنهاجي للتعليم الأولي بالمغرب'}</div>
                  </td>
                </tr>
              </table>
            </td>
            <td style="padding:0 0 12px 0;vertical-align:middle;width:38%;">
              <div style="font-size:11.5px;color:#1F2937;background:#FAF6EE;border:1.5px solid #D9C39E;border-radius:10px;padding:9px 12px;line-height:1.75;text-align:${alignStart};">
                <div>${isFr ? 'Éducatrice / Enseignant(e) :' : 'المربية / الأستاذ(ة):'} <strong style="color:#5C1224;">${esc(plan.teacherName)}</strong></div>
                <div>${isFr ? 'Matière :' : 'المادة / التخصص:'} <strong style="color:#111827;">${esc(plan.specialty)}</strong></div>
                <div>${isFr ? 'Date :' : 'التاريخ:'} <span dir="ltr" style="direction:ltr;unicode-bidi:isolate;font-weight:700;color:#5C1224;">${esc(todayStr)}</span></div>
              </div>
            </td>
          </tr>
        </table>

        <!-- عنوان الجذاذة -->
        <div style="background:#5C1224;border-radius:11px;padding:12px 18px;margin-bottom:14px;text-align:center;">
          <div style="font-size:11.5px;font-weight:700;color:#F3D89B;">${isFr ? 'FICHE PÉDAGOGIQUE — ÉDUCATION PRÉSCOLAIRE' : 'جذاذة تربوية منظّمة — التعليم الأولي'}</div>
          <div style="font-size:17px;font-weight:800;color:#FFFFFF;margin-top:4px;line-height:1.45;">${esc(plan.activityTitle)}</div>
        </div>

        <!-- جدول البطاقة التقنية -->
        <table dir="${dirAttr}" style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;direction:${dirAttr};">
          <tbody>
            <tr>
              <td style="padding:9px 11px;border:1.5px solid #D9C39E;background:#FAF6EE;font-weight:800;color:#5C1224;width:23%;text-align:${alignStart};">${isFr ? 'Projet thématique' : 'المشروع الموضوعاتي'}</td>
              <td style="padding:9px 11px;border:1.5px solid #D9C39E;font-weight:700;color:#111827;width:41%;text-align:${alignStart};line-height:1.6;">${esc(plan.projectTheme)}${plan.subTheme ? ` — ${esc(plan.subTheme)}` : ''}</td>
              <td style="padding:9px 11px;border:1.5px solid #D9C39E;background:#FAF6EE;font-weight:800;color:#5C1224;width:18%;text-align:${alignStart};">${isFr ? 'Niveau / Classe' : 'المستوى / القسم'}</td>
              <td style="padding:9px 11px;border:1.5px solid #D9C39E;font-weight:800;color:#7A1C32;text-align:center;"><span dir="ltr" style="direction:ltr;unicode-bidi:isolate;">${esc(plan.levelCode)}${plan.classCode ? ` (${esc(plan.classCode)})` : ''}</span></td>
            </tr>
            <tr>
              <td style="padding:9px 11px;border:1.5px solid #D9C39E;background:#FAF6EE;font-weight:800;color:#5C1224;text-align:${alignStart};">${isFr ? 'Domaine d’apprentissage' : 'المجال التعلمي'}</td>
              <td style="padding:9px 11px;border:1.5px solid #D9C39E;font-weight:700;color:#4C1D95;text-align:${alignStart};line-height:1.6;">${esc(plan.learningDomain)}</td>
              <td style="padding:9px 11px;border:1.5px solid #D9C39E;background:#FAF6EE;font-weight:800;color:#5C1224;text-align:${alignStart};">${isFr ? 'Durée / Semaine' : 'المدة / الأسبوع'}</td>
              <td style="padding:9px 11px;border:1.5px solid #D9C39E;font-weight:700;color:#111827;text-align:center;">${plan.durationMinutes} ${isFr ? 'min' : 'دقيقة'}${plan.weekLabel ? ` • ${esc(plan.weekLabel)}` : ''}</td>
            </tr>
          </tbody>
        </table>

        <!-- الأهداف والوسائل الديداكتيكية (جدول متوازن RTL/LTR) -->
        <table dir="${dirAttr}" style="width:100%;border-collapse:separate;border-spacing:0;margin-bottom:14px;font-size:12px;direction:${dirAttr};">
          <tr>
            <td style="width:49%;vertical-align:top;border:1.5px solid #D9C39E;border-radius:10px;padding:11px 13px;background:#FFFDF9;text-align:${alignStart};">
              <div style="font-weight:800;font-size:12.5px;color:#5C1224;border-bottom:1.5px solid #EADBC2;padding-bottom:5px;margin-bottom:7px;">${isFr ? 'Objectifs d’apprentissage' : 'الأهداف التعلمية'}</div>
              <div style="line-height:1.85;color:#111827;">${nl2br(plan.objectives)}</div>
            </td>
            <td style="width:2%;"></td>
            <td style="width:49%;vertical-align:top;border:1.5px solid #D9C39E;border-radius:10px;padding:11px 13px;background:#FFFDF9;text-align:${alignStart};">
              <div style="font-weight:800;font-size:12.5px;color:#8F641B;border-bottom:1.5px solid #EADBC2;padding-bottom:5px;margin-bottom:7px;">${isFr ? 'Moyens et supports didactiques' : 'الوسائل والمعينات الديداكتيكية'}</div>
              <div style="line-height:1.85;color:#111827;">${nl2br(plan.didacticTools)}</div>
            </td>
          </tr>
        </table>

        <!-- جدول سيرورة النشاط (المراحل الثلاث) -->
        <table dir="${dirAttr}" style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;direction:${dirAttr};">
          <thead>
            <tr style="background:#5C1224;color:#FFFFFF;">
              <th style="padding:10px 12px;border:1.5px solid #5C1224;width:26%;text-align:${alignStart};font-weight:800;">${isFr ? 'Étapes de la séance' : 'مراحل سيرورة النشاط'}</th>
              <th style="padding:10px 12px;border:1.5px solid #5C1224;text-align:${alignStart};font-weight:800;">${isFr ? 'Activités de l’éducatrice et des enfants' : 'أنشطة المربية وأنشطة الأطفال'}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding:11px 12px;border:1.5px solid #D9C39E;background:#FDF2F4;font-weight:800;color:#7A1C32;vertical-align:top;text-align:${alignStart};">
                <div style="font-size:12.5px;">1. ${isFr ? 'Observation et découverte' : 'ملاحظة واستكشاف'}</div>
                <div style="font-size:10.5px;font-weight:600;color:#6B7280;margin-top:4px;">${isFr ? 'Mise en situation' : 'التمهيد والانطلاق'}</div>
              </td>
              <td style="padding:11px 13px;border:1.5px solid #D9C39E;line-height:1.85;color:#111827;background:#FFFFFF;text-align:${alignStart};">${nl2br(plan.phaseObservation)}</td>
            </tr>
            <tr>
              <td style="padding:11px 12px;border:1.5px solid #D9C39E;background:#F5F3FF;font-weight:800;color:#4C1D95;vertical-align:top;text-align:${alignStart};">
                <div style="font-size:12.5px;">2. ${isFr ? 'Pratique et construction' : 'ممارسة وبناء'}</div>
                <div style="font-size:10.5px;font-weight:600;color:#6B7280;margin-top:4px;">${isFr ? 'Manipulation guidée' : 'البناء والممارسة الموجهة'}</div>
              </td>
              <td style="padding:11px 13px;border:1.5px solid #D9C39E;line-height:1.85;color:#111827;background:#FFFFFF;text-align:${alignStart};">${nl2br(plan.phasePractice)}</td>
            </tr>
            <tr>
              <td style="padding:11px 12px;border:1.5px solid #D9C39E;background:#ECFDF5;font-weight:800;color:#065F46;vertical-align:top;text-align:${alignStart};">
                <div style="font-size:12.5px;">3. ${isFr ? 'Application et réinvestissement' : 'تطبيق وتوظيف'}</div>
                <div style="font-size:10.5px;font-weight:600;color:#6B7280;margin-top:4px;">${isFr ? 'Transfert & autonomie' : 'التطبيق والإنتاج الفردي'}</div>
              </td>
              <td style="padding:11px 13px;border:1.5px solid #D9C39E;line-height:1.85;color:#111827;background:#FFFFFF;text-align:${alignStart};">${nl2br(plan.phaseApplication)}</td>
            </tr>
          </tbody>
        </table>

        ${
          plan.evaluationNotes
            ? `<div style="border:1.5px solid #D9C39E;border-radius:10px;padding:11px 13px;background:#FAF6EE;font-size:12px;margin-bottom:12px;text-align:${alignStart};">
                <strong style="color:#5C1224;font-size:12.5px;">${isFr ? 'Évaluation, remédiation et observations :' : 'التقويم والدعم وملاحظات المربية:'}</strong>
                <div style="margin-top:5px;line-height:1.8;color:#111827;">${nl2br(plan.evaluationNotes)}</div>
              </div>`
            : ''
        }

        ${
          plan.adminFeedback
            ? `<div style="border:1.5px solid #6EE7B7;border-radius:10px;padding:11px 13px;background:#ECFDF5;font-size:12px;margin-bottom:12px;text-align:${alignStart};">
                <strong style="color:#065F46;font-size:12.5px;">${isFr ? 'Observation et visa de la direction :' : 'توجيه وملاحظة الإدارة:'}</strong>
                <div style="margin-top:5px;line-height:1.8;color:#064E3B;">${nl2br(plan.adminFeedback)}</div>
              </div>`
            : ''
        }

        <!-- التذييل والتوقيعات والختم الرسمي -->
        <table dir="${dirAttr}" style="width:100%;border-collapse:collapse;margin-top:16px;border-top:2px solid #D9C39E;direction:${dirAttr};">
          <tr>
            <td style="padding-top:12px;vertical-align:bottom;font-size:11.5px;color:#1F2937;line-height:1.85;text-align:${alignStart};">
              <div><strong>${isFr ? 'Signature de l’éducatrice :' : 'توقيع المربية / الأستاذ(ة):'}</strong> ${esc(plan.teacherName)}</div>
              <div><strong>${isFr ? 'Statut :' : 'حالة الجذاذة:'}</strong> ${
                plan.status === 'approved'
                  ? isFr
                    ? 'Approuvée par la direction ✓'
                    : 'مصادق عليها من طرف الإدارة ✓'
                  : plan.status === 'reviewed'
                    ? isFr
                      ? 'Consultée par la direction'
                      : 'تمت مراجعتها من طرف الإدارة'
                    : plan.status === 'submitted'
                      ? isFr
                        ? 'Envoyée à la direction'
                        : 'مرسلة إلى الإدارة'
                      : isFr
                        ? 'Brouillon'
                        : 'مسودة'
              }</div>
            </td>
            <td style="padding-top:12px;vertical-align:bottom;text-align:${isFr ? 'right' : 'left'};width:130px;">
              ${
                plan.status === 'approved'
                  ? renderOfficialStampHtml(inst, { size: 96, logoSrcOverride: monoLogo })
                  : `<div style="display:inline-block;font-size:11px;font-weight:800;color:#475569;border:1.5px dashed #94A3B8;border-radius:10px;padding:12px 18px;background:#F8FAFC;">${isFr ? 'Visa de la direction' : 'تأشيرة الإدارة'}</div>`
              }
            </td>
          </tr>
        </table>
      </div>
    `;

    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
    const imgs = Array.from(host.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          img.complete ||
          new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          })
      )
    );

    const canvas = await html2canvas(host, safeCanvasOpts('#ffffff'));
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const totalImgHeightMm = (canvas.height * pageWidth) / canvas.width;

    if (totalImgHeightMm <= pageHeight) {
      pdf.addImage(
        canvas.toDataURL('image/png'),
        'PNG',
        0,
        0,
        pageWidth,
        totalImgHeightMm,
        undefined,
        'NONE'
      );
    } else {
      // تقسيم تلقائي نظيف على صفحات A4 بدون تشويه أو ضغط للكتابة
      const pageCanvasHeightPx = Math.floor((pageHeight / pageWidth) * canvas.width);
      let renderedPx = 0;
      let pageIndex = 0;
      while (renderedPx < canvas.height) {
        const sliceH = Math.min(pageCanvasHeightPx, canvas.height - renderedPx);
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = sliceH;
        const ctx = sliceCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
          ctx.drawImage(canvas, 0, renderedPx, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
        }
        if (pageIndex > 0) pdf.addPage();
        const sliceHeightMm = (sliceH * pageWidth) / canvas.width;
        pdf.addImage(
          sliceCanvas.toDataURL('image/png'),
          'PNG',
          0,
          0,
          pageWidth,
          sliceHeightMm,
          undefined,
          'NONE'
        );
        renderedPx += sliceH;
        pageIndex += 1;
      }
    }

    const safeTitle = (plan.activityTitle || 'Fiche')
      .replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')
      .slice(0, 45);
    savePdfReliable(pdf, `Fiche_Pedagogique_${plan.levelCode}_${safeTitle}.pdf`);
    return true;
  } finally {
    document.body.removeChild(host);
  }
}

/**
 * تنزيل ملف نصي مرتب (UTF-8) لبيانات دخول فردية دون الحاجة لنوافذ منبثقة.
 */
/**
 * تنزيل بطاقة الهوية المدرسية الرسمية للطفل بصيغة PDF (تتضمن رمز مسار + تاريخ الازدياد + الخاتم الرسمي + QR).
 */
export async function downloadChildStudentIdCardPdfDirect(
  inst: InstitutionSettingsDto,
  child: {
    fullName: string;
    classCode: string;
    levelNameFr: string;
    massarCode?: string;
    birthDate?: string | null;
    birthPlace?: string;
    schoolYearLabel: string;
  }
): Promise<boolean> {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const logoSrc = resolveOfficialLogoSrc(inst);
  const monoLogo = await toMonochromeLogoDataUrl(logoSrc);
  const qrHtml = renderQrCodeImgHtml(OFFICIAL_PORTAL_URL, 92);

  const host = document.createElement('div');
  host.setAttribute('dir', 'rtl');
  host.style.direction = 'rtl';
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.background = '#ffffff';
  host.style.padding = '36px';
  host.style.fontFamily = '"Cairo", "Noto Sans Arabic", Tahoma, Arial, sans-serif';
  host.style.letterSpacing = '0';
  document.body.appendChild(host);

  try {
    host.innerHTML = `
      <div dir="rtl" style="direction:rtl;border:3px solid #7A1C32;border-radius:20px;overflow:hidden;background:#FFFDF9;box-shadow:0 8px 24px rgba(92,18,36,0.12);">
        <div style="background:#5C1224;padding:18px 24px;color:#FFFFFF;">
          <table dir="rtl" style="width:100%;border-collapse:collapse;">
            <tr>
              <td style="width:70px;vertical-align:middle;">${renderLogoHtml(inst, 58)}</td>
              <td style="vertical-align:middle;text-align:right;padding-right:12px;">
                <div style="font-size:17px;font-weight:900;color:#FFFFFF;">${esc(inst.nameAr)}</div>
                <div dir="ltr" style="direction:ltr;unicode-bidi:isolate;font-size:11px;font-weight:700;color:#F3D89B;text-align:right;">${esc(inst.nameFr)}</div>
              </td>
              <td style="vertical-align:middle;text-align:left;">
                <span style="display:inline-block;background:#E8C97E;color:#14161D;padding:5px 12px;border-radius:999px;font-size:11px;font-weight:900;">بطاقة التلميذ المدرسية</span>
              </td>
            </tr>
          </table>
        </div>
        <div style="height:4px;background:#B8862D;"></div>
        <div style="padding:22px 26px;">
          <div style="text-align:center;margin-bottom:16px;">
            <div style="font-size:12px;font-weight:700;color:#8F641B;">CARTE SCOLAIRE OFFICIELLE — بطاقة مدرسية رسمية</div>
            <div style="font-size:21px;font-weight:900;color:#5C1224;margin-top:4px;">${esc(child.fullName)}</div>
          </div>

          <table dir="rtl" style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
            <tr>
              <td style="padding:9px 12px;border:1.5px solid #D9C39E;background:#FAF6EE;font-weight:800;color:#5C1224;width:28%;">رمز مسار (Massar)</td>
              <td style="padding:9px 12px;border:1.5px solid #D9C39E;font-weight:900;font-family:monospace;font-size:15px;color:#111827;"><span dir="ltr" style="direction:ltr;unicode-bidi:isolate;">${esc(child.massarCode || '—')}</span></td>
            </tr>
            <tr>
              <td style="padding:9px 12px;border:1.5px solid #D9C39E;background:#FAF6EE;font-weight:800;color:#5C1224;">تاريخ ومكان الازدياد</td>
              <td style="padding:9px 12px;border:1.5px solid #D9C39E;font-weight:700;color:#111827;">${esc(child.birthDate || '—')}${child.birthPlace ? ` — ${esc(child.birthPlace)}` : ''}</td>
            </tr>
            <tr>
              <td style="padding:9px 12px;border:1.5px solid #D9C39E;background:#FAF6EE;font-weight:800;color:#5C1224;">المستوى والقسم</td>
              <td style="padding:9px 12px;border:1.5px solid #D9C39E;font-weight:800;color:#7A1C32;"><span dir="ltr" style="direction:ltr;unicode-bidi:isolate;">${esc(child.levelNameFr)} — ${esc(child.classCode)}</span></td>
            </tr>
            <tr>
              <td style="padding:9px 12px;border:1.5px solid #D9C39E;background:#FAF6EE;font-weight:800;color:#5C1224;">الموسم الدراسي</td>
              <td style="padding:9px 12px;border:1.5px solid #D9C39E;font-weight:700;color:#111827;"><span dir="ltr" style="direction:ltr;unicode-bidi:isolate;">${esc(child.schoolYearLabel)}</span></td>
            </tr>
          </table>

          <table dir="rtl" style="width:100%;border-collapse:collapse;border-top:1.5px solid #E4D4B7;padding-top:14px;">
            <tr>
              <td style="padding-top:12px;vertical-align:middle;text-align:right;">
                ${renderOfficialStampHtml(inst, { size: 96, logoSrcOverride: monoLogo })}
              </td>
              <td style="padding-top:12px;vertical-align:middle;text-align:left;width:130px;">
                <div style="display:inline-block;text-align:center;">
                  ${qrHtml}
                  <div style="font-size:9px;font-weight:700;color:#5C1224;margin-top:3px;">بوابة السنابل</div>
                </div>
              </td>
            </tr>
          </table>
        </div>
      </div>
    `;

    if (document.fonts?.ready) await document.fonts.ready;
    const canvas = await html2canvas(host, safeCanvasOpts('#ffffff'));
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    const pw = pdf.internal.pageSize.getWidth();
    const imgH = (canvas.height * pw) / canvas.width;
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 12, pw, imgH, undefined, 'NONE');
    const safeName = child.fullName.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_').slice(0, 40);
    savePdfReliable(pdf, `Carte_Scolaire_${safeName}.pdf`);
    return true;
  } finally {
    document.body.removeChild(host);
  }
}

/**
 * تنزيل لائحة الأطفال المرشحين للانتقال إلى التعليم الابتدائي (GS / سن التمدرس) بصيغة PDF A4.
 */
export async function downloadPrimaryTransitionPdfDirect(
  inst: InstitutionSettingsDto,
  schoolYearLabel: string,
  childrenList: Array<{
    fullName: string;
    classCode: string;
    massarCode?: string;
    birthDate?: string | null;
    birthPlace?: string;
  }>
): Promise<boolean> {
  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const logoSrc = resolveOfficialLogoSrc(inst);
  const monoLogo = await toMonochromeLogoDataUrl(logoSrc);

  const host = document.createElement('div');
  host.setAttribute('dir', 'rtl');
  host.style.direction = 'rtl';
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.background = '#ffffff';
  host.style.padding = '24px 28px';
  host.style.fontFamily = '"Cairo", "Noto Sans Arabic", Tahoma, Arial, sans-serif';
  host.style.letterSpacing = '0';
  document.body.appendChild(host);

  try {
    const rowsHtml = childrenList
      .map(
        (c, idx) => `<tr>
          <td style="padding:7px 8px;border:1px solid #D9C39E;text-align:center;font-weight:700;">${idx + 1}</td>
          <td style="padding:7px 9px;border:1px solid #D9C39E;font-weight:800;color:#5C1224;">${esc(c.fullName)}</td>
          <td style="padding:7px 9px;border:1px solid #D9C39E;font-family:monospace;font-weight:800;text-align:center;"><span dir="ltr">${esc(c.massarCode || '—')}</span></td>
          <td style="padding:7px 8px;border:1px solid #D9C39E;text-align:center;font-weight:700;">${esc(c.classCode)}</td>
          <td style="padding:7px 8px;border:1px solid #D9C39E;text-align:center;"><span dir="ltr">${esc(c.birthDate || '—')}</span></td>
          <td style="padding:7px 8px;border:1px solid #D9C39E;">${esc(c.birthPlace || '—')}</td>
        </tr>`
      )
      .join('');

    host.innerHTML = `
      <div dir="rtl" style="direction:rtl;">
        <table dir="rtl" style="width:100%;border-collapse:collapse;border-bottom:2.5px solid #7A1C32;margin-bottom:14px;">
          <tr>
            <td style="padding-bottom:10px;width:65%;">
              <table dir="rtl" style="border-collapse:collapse;">
                <tr>
                  <td style="padding-left:10px;">${renderLogoHtml(inst, 52)}</td>
                  <td>
                    <div style="font-size:15px;font-weight:900;color:#5C1224;">${esc(inst.nameAr)}</div>
                    <div dir="ltr" style="font-size:10px;font-weight:700;color:#8F641B;text-align:right;">${esc(inst.nameFr)}</div>
                  </td>
                </tr>
              </table>
            </td>
            <td style="padding-bottom:10px;text-align:left;font-size:11px;font-weight:800;color:#5C1224;">
              الموسم الدراسي: <span dir="ltr">${esc(schoolYearLabel)}</span><br/>
              العدد الإجمالي: ${childrenList.length} تلميذ(ة)
            </td>
          </tr>
        </table>

        <div style="background:#5C1224;color:#FFFFFF;border-radius:10px;padding:10px 14px;text-align:center;margin-bottom:14px;">
          <div style="font-size:15px;font-weight:900;">لائحة الأطفال المرشحين للانتقال إلى التعليم الابتدائي (Grande Section)</div>
          <div dir="ltr" style="font-size:10.5px;color:#F3D89B;margin-top:2px;">Liste officielle de passage vers l'Enseignement Primaire — Codes Massar</div>
        </div>

        <table dir="rtl" style="width:100%;border-collapse:collapse;font-size:11px;">
          <thead>
            <tr style="background:#FAF6EE;color:#5C1224;">
              <th style="padding:8px;border:1px solid #D9C39E;width:36px;">#</th>
              <th style="padding:8px;border:1px solid #D9C39E;text-align:right;">الاسم الكامل</th>
              <th style="padding:8px;border:1px solid #D9C39E;">رمز مسار (Massar)</th>
              <th style="padding:8px;border:1px solid #D9C39E;">القسم</th>
              <th style="padding:8px;border:1px solid #D9C39E;">تاريخ الازدياد</th>
              <th style="padding:8px;border:1px solid #D9C39E;">مكان الازدياد</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div style="margin-top:16px;text-align:left;">
          ${renderOfficialStampHtml(inst, { size: 92, logoSrcOverride: monoLogo })}
        </div>
      </div>
    `;

    if (document.fonts?.ready) await document.fonts.ready;
    const canvas = await html2canvas(host, safeCanvasOpts('#ffffff'));
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const totalH = (canvas.height * pageWidth) / canvas.width;

    if (totalH <= pageHeight) {
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, pageWidth, totalH, undefined, 'NONE');
    } else {
      const slicePx = Math.floor((pageHeight / pageWidth) * canvas.width);
      let y = 0;
      let idx = 0;
      while (y < canvas.height) {
        const h = Math.min(slicePx, canvas.height - y);
        const sc = document.createElement('canvas');
        sc.width = canvas.width;
        sc.height = h;
        const ctx = sc.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, sc.width, sc.height);
          ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
        }
        if (idx > 0) pdf.addPage();
        pdf.addImage(sc.toDataURL('image/png'), 'PNG', 0, 0, pageWidth, (h * pageWidth) / canvas.width, undefined, 'NONE');
        y += h;
        idx++;
      }
    }

    savePdfReliable(pdf, `Liste_Passage_Primaire_GS_${schoolYearLabel.replace(/\//g, '-')}.pdf`);
    return true;
  } finally {
    document.body.removeChild(host);
  }
}

export function downloadCredentialsTextFile(filename: string, lines: string[]): void {
  const content = '\uFEFF' + lines.join('\r\n') + '\r\n';
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 10_000);
}

/**
 * تنزيل لائحة بيانات الدخول بصيغة CSV متوافقة مع Excel واللغة العربية (UTF-8 BOM).
 */
export function downloadCredentialsCsvFile(
  filename: string,
  headers: string[],
  rows: string[][]
): void {
  const csvCell = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ];
  const content = '\uFEFF' + lines.join('\r\n') + '\r\n';
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 10_000);
}
