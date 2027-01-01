import type { AppSettings } from '../../domain/models/types';

const FONT_STACK_AR: Record<AppSettings['arabicFont'], string> = {
  'IBM Plex Sans Arabic': '"IBM Plex Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif',
  Cairo: '"Cairo", "IBM Plex Sans Arabic", sans-serif',
  Tajawal: '"Tajawal", "IBM Plex Sans Arabic", sans-serif',
  Almarai: '"Almarai", "IBM Plex Sans Arabic", sans-serif',
  'Noto Sans Arabic': '"Noto Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif',
};

const FONT_SIZE_BASE: Record<AppSettings['fontScale'], string> = {
  sm: '14.5px',
  md: '16px',
  lg: '17.5px',
};

const CARD_RADIUS: Record<AppSettings['cardStyle'], string> = {
  rounded: '16px',
  soft: '24px',
  sharp: '6px',
};

const BTN_RADIUS: Record<AppSettings['buttonStyle'], string> = {
  rounded: '12px',
  pill: '9999px',
  square: '4px',
};

function darkenHex(hex: string, factor = 0.22): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#064e3b';
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - factor)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - factor)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function tintHex(hex: string, alpha = 0.11): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 'rgba(11,107,83,0.11)';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * تطبيق إعدادات المظهر والألوان والخطوط والهوية فعلياً على كامل واجهات التطبيق والتقارير.
 */
export function applyAppSettingsToDocument(settings: AppSettings): void {
  const root = document.documentElement;
  const isDark = settings.themeMode === 'dark';

  root.style.setProperty('--color-emerald-brand', settings.primaryColor);
  root.style.setProperty('--color-emerald-deep', isDark ? '#e6f4ee' : darkenHex(settings.primaryColor, 0.28));
  root.style.setProperty('--color-emerald-soft', isDark ? tintHex(settings.primaryColor, 0.22) : tintHex(settings.primaryColor, 0.1));
  root.style.setProperty('--color-gold-brand', settings.secondaryColor);
  root.style.setProperty('--color-gold-dark', isDark ? '#f3dc9e' : darkenHex(settings.secondaryColor, 0.22));
  root.style.setProperty('--color-gold-soft', isDark ? tintHex(settings.secondaryColor, 0.18) : tintHex(settings.secondaryColor, 0.12));

  root.style.setProperty('--color-ivory', isDark ? '#0f1715' : settings.appBgColor);
  root.style.setProperty('--color-surface', isDark ? '#17221e' : settings.cardBgColor);
  root.style.setProperty('--app-menu-bg', isDark ? '#131d19' : settings.menuBgColor);
  root.style.setProperty('--app-text', isDark ? '#eaf2ee' : settings.textColor);
  root.style.setProperty('--app-icon', isDark ? '#9ecdb8' : settings.iconColor);
  root.style.setProperty('--app-button', settings.buttonColor);
  root.style.setProperty('--app-card-radius', CARD_RADIUS[settings.cardStyle]);
  root.style.setProperty('--app-btn-radius', BTN_RADIUS[settings.buttonStyle]);
  root.style.setProperty(
    '--app-card-pad',
    settings.spacingDensity === 'compact' ? '0.9rem' : '1.25rem'
  );
  root.style.setProperty('--font-sans', FONT_STACK_AR[settings.arabicFont]);
  root.style.setProperty('--font-latin', `"${settings.latinFont}", system-ui, sans-serif`);
  root.style.fontSize = FONT_SIZE_BASE[settings.fontScale];

  root.dataset.themeMode = settings.themeMode;
  root.dataset.cardStyle = settings.cardStyle;
  root.dataset.buttonStyle = settings.buttonStyle;
  root.dataset.headingScale = settings.headingScale;
  root.dataset.density = settings.spacingDensity;

  document.title = `${settings.institutionNameAr} – ${settings.appNameAr}`;
}
