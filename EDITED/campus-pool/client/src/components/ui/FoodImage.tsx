import React, { useState } from 'react';
import { cn } from '@/lib/utils';

interface FoodImageProps {
  src: string;
  alt: string;
  className?: string;
  containerClassName?: string;
  overlayGradient?: boolean;
  priority?: boolean;
}

const FALLBACK_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FFF1E6"/>
          <stop offset="100%" stop-color="#FFD8B8"/>
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#bg)"/>
      <circle cx="200" cy="145" r="68" fill="#FFFFFF" fill-opacity="0.88"/>
      <circle cx="200" cy="145" r="54" fill="none" stroke="#FC8019" stroke-width="3" stroke-dasharray="7 5" opacity="0.5"/>
      <path d="M170 155c0-18 13-32 30-32s30 14 30 32H170z" fill="#FC8019" opacity="0.85"/>
      <rect x="162" y="158" width="76" height="8" rx="4" fill="#E8700F"/>
      <text x="200" y="246" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="700" font-size="16" fill="#7C2D12">Fresh from Kitchen</text>
    </svg>`,
  );

export const FoodImage: React.FC<FoodImageProps> = ({
  src,
  alt,
  className,
  containerClassName,
  overlayGradient = false,
  priority = false,
}) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <div className={cn('relative overflow-hidden bg-muted', containerClassName)}>
      {!loaded && !failed && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-orange-100 via-amber-50 to-orange-200 dark:from-zinc-800 dark:via-zinc-700 dark:to-zinc-800 animate-pulse"
        />
      )}
      <img
        src={failed ? FALLBACK_SVG : src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setFailed(true);
          setLoaded(true);
        }}
        className={cn(
          'w-full h-full object-cover transition-all duration-300',
          loaded ? 'opacity-100 blur-0' : 'opacity-0 blur-sm',
          className,
        )}
      />
      {overlayGradient && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent"
        />
      )}
    </div>
  );
};
