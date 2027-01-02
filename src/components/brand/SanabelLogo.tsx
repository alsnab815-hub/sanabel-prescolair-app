import { useEffect, useState } from 'react';
import { useAuth } from '../../application/AuthContext';
import type { InstitutionSettingsDto } from '../../domain/officialTypes';

export function SanabelLogo({
  size = 42,
  showText = false,
  compact = false,
  inverted = false,
  forReport = false,
  circularCrop = false,
  institutionOverride,
}: {
  size?: number;
  showText?: boolean;
  compact?: boolean;
  inverted?: boolean;
  forReport?: boolean;
  circularCrop?: boolean;
  institutionOverride?: InstitutionSettingsDto | null;
}) {
  const auth = useAuth();
  const inst = institutionOverride || auth.institution;
  const primarySrc = forReport
    ? inst.logoDataUrl || inst.logoUrl || '/api/institution/logo'
    : inst.logoUrl || inst.logoDataUrl || '/api/institution/logo';
  const fallbackSrc =
    !forReport && inst.logoUrl && inst.logoDataUrl ? inst.logoDataUrl : null;
  const [srcStage, setSrcStage] = useState<'primary' | 'fallback' | 'svg'>('primary');

  useEffect(() => {
    setSrcStage('primary');
  }, [primarySrc, fallbackSrc]);

  const activeImgSrc =
    srcStage === 'primary'
      ? primarySrc
      : srcStage === 'fallback'
        ? fallbackSrc
        : null;

  const handleImgError = () => {
    if (srcStage === 'primary' && fallbackSrc) {
      setSrcStage('fallback');
    } else {
      setSrcStage('svg');
    }
  };

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <div
        className={`shrink-0 overflow-hidden ${
          circularCrop
            ? 'rounded-full bg-[#5A1123]'
            : `rounded-2xl shadow-sm ring-1 ${
                inverted
                  ? 'bg-white/95 ring-white/40'
                  : 'bg-white ring-sage-200'
              }`
        }`}
        style={{ width: size, height: size }}
      >
        {activeImgSrc ? (
          <img
            src={activeImgSrc}
            alt={inst.nameAr}
            onError={handleImgError}
            className={
              circularCrop
                ? 'h-full w-full rounded-full object-cover object-center'
                : 'h-full w-full object-contain p-1'
            }
          />
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 64 64"
            className="h-full w-full"
            aria-label={inst.nameFr}
            role="img"
          >
            <rect width="64" height="64" rx="14" fill="#7A1C32" />
            <rect
              x="4"
              y="4"
              width="56"
              height="56"
              rx="11"
              stroke="#BAE6FD"
              strokeWidth="1.5"
              strokeOpacity="0.85"
              fill="none"
            />
            <path
              d="M32 50V18"
              stroke="#E0F2FE"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M32 15.5C29.4 19 29.4 23 32 26.5C34.6 23 34.6 19 32 15.5Z"
              fill="#E0F2FE"
            />
            <path
              d="M31 28C26.4 27.5 23.4 24.4 22.4 20.8C26.1 21.1 29.2 23.9 31 28Z"
              fill="#7DD3FC"
            />
            <path
              d="M33 28C37.6 27.5 40.6 24.4 41.6 20.8C37.9 21.1 34.8 23.9 33 28Z"
              fill="#7DD3FC"
            />
            <path
              d="M31 36C25.9 35.4 22.7 32 21.5 28C25.6 28.4 29 31.4 31 36Z"
              fill="#E0F2FE"
            />
            <path
              d="M33 36C38.1 35.4 41.3 32 42.5 28C38.4 28.4 35 31.4 33 36Z"
              fill="#E0F2FE"
            />
            <path
              d="M31 44C26.4 43.4 23.7 40.4 22.7 37C26.2 37.3 29.3 40 31 44Z"
              fill="#7DD3FC"
            />
            <path
              d="M33 44C37.6 43.4 40.3 40.4 41.3 37C37.8 37.3 34.7 40 33 44Z"
              fill="#7DD3FC"
            />
          </svg>
        )}
      </div>

      {showText && (
        <div className="min-w-0 leading-tight">
          <div
            className={`truncate font-bold tracking-tight ${
              inverted ? 'text-white' : 'text-emerald-deep'
            } ${compact ? 'text-sm' : 'text-[15px]'}`}
          >
            {inst.nameAr}
          </div>
          {!compact && (
            <div
              className={`mt-0.5 truncate text-[11px] font-medium ${
                inverted ? 'text-sky-100' : 'text-sage-600'
              }`}
              dir="ltr"
            >
              {inst.nameFr}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
