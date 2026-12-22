import React from 'react';

/**
 * Original Campus Pool brand mark: warm orange location pin + stylized fork silhouette.
 */
export const CampusPoolLogo: React.FC<{ size?: number; showText?: boolean; className?: string }> = ({
  size = 34,
  showText = true,
  className = '',
}) => (
  <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="cpPinGrad" x1="6" y1="2" x2="34" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF963E" />
          <stop offset="100%" stopColor="#FC8019" />
        </linearGradient>
      </defs>
      <path
        d="M20 2C11.716 2 5 8.716 5 17C5 26.8 16.9 36.4 19.1 38.1C19.63 38.51 20.37 38.51 20.9 38.1C23.1 36.4 35 26.8 35 17C35 8.716 28.284 2 20 2Z"
        fill="url(#cpPinGrad)"
      />
      {/* Fork silhouette inside pin */}
      <path
        d="M16 10.5V16C16 17.6 17.1 18.9 18.6 19.3V27.5C18.6 28.1 19.2 28.6 20 28.6C20.8 28.6 21.4 28.1 21.4 27.5V19.3C22.9 18.9 24 17.6 24 16V10.5C24 10.1 23.7 9.8 23.3 9.8C22.9 9.8 22.6 10.1 22.6 10.5V14.5H21.2V10.5C21.2 10.1 20.9 9.8 20.5 9.8C20.1 9.8 19.8 10.1 19.8 10.5V14.5H18.4V10.5C18.4 10.1 18.1 9.8 17.7 9.8C17.3 9.8 17 10.1 17 10.5V14.5H16V10.5Z"
        fill="#FFFFFF"
      />
    </svg>
    {showText && (
      <span className="font-display font-extrabold tracking-tight text-xl leading-none">
        Campus<span className="text-primary">Pool</span>
      </span>
    )}
  </span>
);

export const EmptyIllustration: React.FC<{ title?: string; subtitle?: string; icon?: 'cart' | 'search' | 'orders' | 'bell' }> = ({
  icon = 'cart',
}) => {
  const glyph = icon === 'search' ? '🔍' : icon === 'orders' ? '🛵' : icon === 'bell' ? '🔔' : '🍲';
  return (
    <svg width="136" height="110" viewBox="0 0 136 110" fill="none" aria-hidden="true" className="mx-auto">
      <ellipse cx="68" cy="95" rx="48" ry="8" fill="#FC8019" fillOpacity="0.12" />
      <circle cx="68" cy="52" r="38" fill="#FFF0E5" stroke="#FC8019" strokeOpacity="0.25" strokeWidth="2" />
      <circle cx="104" cy="24" r="6" fill="#1BA672" fillOpacity="0.25" />
      <circle cx="28" cy="34" r="4" fill="#FC8019" fillOpacity="0.3" />
      <text x="68" y="62" textAnchor="middle" fontSize="34">
        {glyph}
      </text>
    </svg>
  );
};

export const VegMarker: React.FC<{ isVeg: boolean; size?: 'sm' | 'md' }> = ({ isVeg, size = 'sm' }) => {
  const dim = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  const dot = size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5';
  return (
    <span
      title={isVeg ? 'Pure Veg' : 'Non-Veg'}
      aria-label={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
      className={`inline-flex items-center justify-center rounded-[4px] border-[1.5px] shrink-0 ${dim} ${
        isVeg ? 'border-success' : 'border-danger'
      }`}
    >
      <span className={`rounded-full ${dot} ${isVeg ? 'bg-success' : 'bg-danger'}`} />
    </span>
  );
};
