'use client';

import { useState } from 'react';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
type AvatarShape = 'circle' | 'square';

export interface AvatarProps {
  src: string | null | undefined;
  name: string;
  size?: AvatarSize;
  shape?: AvatarShape;
  className?: string;
}

const sizes: Record<AvatarSize, string> = {
  xs: 'size-5 text-[9px]',
  sm: 'size-6 text-[10px]',
  md: 'size-8 text-xs',
  lg: 'size-11 text-sm',
  xl: 'size-14 text-base',
};

const shapes: Record<AvatarShape, string> = {
  circle: 'rounded-full',
  square: 'rounded-md',
};

/** Iniciales para cuando no hay imagen disponible. */
function initials(value: string): string {
  const parts = value.trim().split(/\s+/);
  if (parts.length >= 2 && parts[0] && parts[1]) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return value.trim().slice(0, 2).toUpperCase();
}

export function Avatar({ src, name, size = 'md', shape = 'circle', className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const base = ['shrink-0', sizes[size], shapes[shape], className].filter(Boolean).join(' ');

  if (src && failedSrc !== src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => setFailedSrc(src)}
        className={`${base} object-cover`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${base} inline-flex items-center justify-center bg-surface-overlay font-medium text-text-secondary`}
    >
      {initials(name)}
    </span>
  );
}
