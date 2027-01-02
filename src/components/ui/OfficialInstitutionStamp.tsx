import { useId } from 'react';
import type { InstitutionSettingsDto } from '../../domain/officialTypes';
import { resolveOfficialLogoSrc } from '../../features/reports/officialStamp';

interface OfficialInstitutionStampProps {
  institution?: InstitutionSettingsDto | null;
  size?: number;
  className?: string;
}

const STAMP_AR_TEXT = 'مؤسسة السنابل للتربية والتعليم الأولي';
const STAMP_FR_TEXT = 'Institution Al-Sanabel – École Préscolaire Privée';

/**
 * الخاتم الرسمي الدائري الموحد لمؤسسة السنابل باللونين الأسود والأبيض (مكوّن React قابل لإعادة الاستعمال).
 */
export function OfficialInstitutionStamp({
  institution,
  size = 116,
  className = '',
}: OfficialInstitutionStampProps) {
  const reactId = useId().replace(/:/g, '');
  const arPathId = `stamp_ar_${reactId}`;
  const frPathId = `stamp_fr_${reactId}`;
  const logoSrc = resolveOfficialLogoSrc(institution);
  const innerDiameter = Math.round(size * 0.49);

  return (
    <div
      className={`relative inline-block select-none rounded-full bg-white ${className}`}
      style={{ width: size, height: size }}
      aria-label="الخاتم الرسمي لمؤسسة السنابل للتربية والتعليم الأولي"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 240 240"
        width={size}
        height={size}
        className="block h-full w-full"
      >
        <defs>
          <path id={arPathId} d="M 31,120 A 89,89 0 0,1 209,120" fill="none" />
          <path id={frPathId} d="M 27,125 A 93,93 0 0,0 213,125" fill="none" />
        </defs>

        <circle cx="120" cy="120" r="115" fill="#FFFFFF" stroke="#000000" strokeWidth="3.2" />
        <circle cx="120" cy="120" r="109.5" fill="none" stroke="#000000" strokeWidth="1.1" />
        <circle cx="120" cy="120" r="67" fill="#FFFFFF" stroke="#000000" strokeWidth="2.2" />
        <circle cx="120" cy="120" r="62.5" fill="none" stroke="#000000" strokeWidth="0.9" />

        <text x="27" y="124" textAnchor="middle" fill="#000000" fontSize="11" fontFamily="Arial, sans-serif">
          ★
        </text>
        <text x="213" y="124" textAnchor="middle" fill="#000000" fontSize="11" fontFamily="Arial, sans-serif">
          ★
        </text>

        <text
          fill="#000000"
          fontFamily="'Noto Sans Arabic','Cairo',Tahoma,Arial,sans-serif"
          fontSize="13.2"
          fontWeight="800"
          direction="rtl"
          unicodeBidi="embed"
        >
          <textPath href={`#${arPathId}`} startOffset="50%" textAnchor="middle">
            {STAMP_AR_TEXT}
          </textPath>
        </text>

        <text
          fill="#000000"
          fontFamily="'Inter',Arial,Helvetica,sans-serif"
          fontSize="9.2"
          fontWeight="700"
          letterSpacing="0.15"
        >
          <textPath href={`#${frPathId}`} startOffset="50%" textAnchor="middle">
            {STAMP_FR_TEXT}
          </textPath>
        </text>
      </svg>

      <div
        className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden rounded-full bg-white p-1"
        style={{ width: innerDiameter, height: innerDiameter }}
      >
        <img
          src={logoSrc}
          alt={STAMP_AR_TEXT}
          crossOrigin="anonymous"
          className="h-full w-full object-contain"
          style={{ filter: 'grayscale(100%) contrast(1.45)' }}
        />
      </div>
    </div>
  );
}
