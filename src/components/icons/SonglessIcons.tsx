import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function BrandPulseIcon({ className = 'w-5 h-5', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="12" r="10" fill="currentColor" fillOpacity="0.14" />
      <path
        d="M7.5 14.5C10.5 13.7 13.5 13.8 16.5 15.1"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M8.5 11.4C11.1 10.6 14.1 10.8 16.2 12"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M9.5 8.4C11.7 7.8 14.2 8 15.8 8.9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Authentic Nepali pleated steamed momo SVG vector model
 */
export function NepaliMomoIcon({ className = 'w-5 h-5', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <radialGradient id="momoDough" cx="45%" cy="40%" r="55%">
          <stop offset="0%" stopColor="#FFFBF2" />
          <stop offset="70%" stopColor="#F5E4BE" />
          <stop offset="100%" stopColor="#D9BA8B" />
        </radialGradient>
        <linearGradient id="momoKnot" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFF2D6" />
          <stop offset="100%" stopColor="#CF9F6A" />
        </linearGradient>
      </defs>

      {/* Gentle rising steam trails */}
      <path
        d="M16 6.5C15 5.5 16 4.2 15.5 3"
        stroke="#E9D5A1"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeOpacity="0.75"
      />
      <path
        d="M24 6.5C25 5.5 24 4.2 24.5 3"
        stroke="#E9D5A1"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeOpacity="0.75"
      />

      {/* Dumpling Base Body */}
      <path
        d="M20 9C15.8 9 13.5 11.5 11.2 14.5C6.8 20 4.8 25.5 6.2 30.5C7.5 35.5 12.8 37.8 20 37.8C27.2 37.8 32.5 35.5 33.8 30.5C35.2 25.5 33.2 20 28.8 14.5C26.5 11.5 24.2 9 20 9Z"
        fill="url(#momoDough)"
        stroke="#3F2D1C"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Center Pleated Crown Knot */}
      <path
        d="M17 12C17.5 9.5 18.8 7.2 20 7.2C21.2 7.2 22.5 9.5 23 12C22 13 21 13.5 20 13.5C19 13.5 18 13 17 12Z"
        fill="url(#momoKnot)"
        stroke="#3F2D1C"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />

      {/* Traditional Momo Pleat Fold Creases */}
      <path
        d="M20 13.5V28"
        stroke="#3F2D1C"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M16.8 14.2C14.5 18 13.2 22.2 12.5 26.5"
        stroke="#3F2D1C"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M23.2 14.2C25.5 18 26.8 22.2 27.5 26.5"
        stroke="#3F2D1C"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M13.8 17.5C11.8 20.2 10.5 23.2 10 26"
        stroke="#3F2D1C"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M26.2 17.5C28.2 20.2 29.5 23.2 30 26"
        stroke="#3F2D1C"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PlayGlyph({ className = 'w-6 h-6', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true" {...props}>
      <path d="M8.2 5.4C7.5 5 6.6 5.5 6.6 6.3V17.7C6.6 18.5 7.5 19 8.2 18.6L18.1 12.9C18.8 12.5 18.8 11.5 18.1 11.1L8.2 5.4Z" />
    </svg>
  );
}

export function PauseGlyph({ className = 'w-6 h-6', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true" {...props}>
      <rect x="6.5" y="5.5" width="3.8" height="13" rx="1.2" />
      <rect x="13.7" y="5.5" width="3.8" height="13" rx="1.2" />
    </svg>
  );
}

export function TodayIcon({ className = 'w-[18px] h-[18px]', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <path
        d="M4.5 13.5V10.5C4.5 6.36 7.86 3 12 3C16.14 3 19.5 6.36 19.5 10.5V13.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <rect
        x="3.5"
        y="12.5"
        width="3.8"
        height="7"
        rx="1.8"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <rect
        x="16.7"
        y="12.5"
        width="3.8"
        height="7"
        rx="1.8"
        stroke="currentColor"
        strokeWidth="1.7"
      />
    </svg>
  );
}

export function UnlimitedIcon({ className = 'w-[18px] h-[18px]', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
      <path
        d="M7.8 9.2C8.8 7.9 10.3 7.1 12 7.1"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PartyIcon({ className = 'w-[18px] h-[18px]', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <circle cx="9.2" cy="8.5" r="2.8" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M4.2 18.5C4.2 15.8 6.4 13.8 9.2 13.8C12 13.8 14.2 15.8 14.2 18.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="16.2" cy="9.5" r="2.1" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M15.8 14.2C18 14.4 19.8 16.1 19.8 18.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RanksIcon({ className = 'w-[18px] h-[18px]', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <rect x="4" y="12" width="4" height="7.5" rx="1.2" stroke="currentColor" strokeWidth="1.7" />
      <rect x="10" y="5" width="4" height="14.5" rx="1.2" stroke="currentColor" strokeWidth="1.7" />
      <rect x="16" y="9" width="4" height="10.5" rx="1.2" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

export function GuideIcon({ className = 'w-[18px] h-[18px]', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M9.8 9.6C10.1 8.4 11 7.7 12.1 7.7C13.4 7.7 14.3 8.5 14.3 9.7C14.3 10.7 13.6 11.3 12.6 11.9C12.1 12.2 11.9 12.6 11.9 13.3V13.7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="12" cy="16.4" r="1" fill="currentColor" />
    </svg>
  );
}

export function VolumeIcon({ muted, className = 'w-[18px] h-[18px]' }: { muted: boolean; className?: string }) {
  if (muted) {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M11 6.5L7.2 9.5H4.5V14.5H7.2L11 17.5V6.5Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M15.5 9.8L19.5 14.2M19.5 9.8L15.5 14.2"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M11 6.5L7.2 9.5H4.5V14.5H7.2L11 17.5V6.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M14.8 9.2C15.8 10.1 16.3 11 16.3 12C16.3 13 15.8 13.9 14.8 14.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M17.5 6.8C19.1 8.2 19.9 10 19.9 12C19.9 14 19.1 15.8 17.5 17.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}
