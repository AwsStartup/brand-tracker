import React from 'react';

export interface V95HexBadgeProps {
  iconClass: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
  size?: 'md' | 'lg';
}

const TONE_CLASSES: Record<
  NonNullable<V95HexBadgeProps['tone']>,
  { svg: string; icon: string }
> = {
  primary: {
    svg: 'stroke-primary/30 fill-primary/10',
    icon: 'text-primary',
  },
  success: {
    svg: 'stroke-green-500/30 fill-green-500/10',
    icon: 'text-green-600 dark:text-green-400',
  },
  warning: {
    svg: 'stroke-yellow-500/40 fill-yellow-500/15',
    icon: 'text-yellow-700 dark:text-yellow-400',
  },
  danger: {
    svg: 'stroke-red-500/35 fill-red-500/10',
    icon: 'text-red-600 dark:text-red-400',
  },
  neutral: {
    svg: 'stroke-border fill-muted/80',
    icon: 'text-secondary-foreground',
  },
};

/**
 * Authentic Metronic v9.5.0 Tailwind Demo 10 Hexagon SVG Icon Emblem
 * Source: dist/html/demo10/account/home/settings-enterprise.html & notifications.html
 */
export function V95HexBadge({
  iconClass,
  tone = 'primary',
  size = 'lg',
}: V95HexBadgeProps): React.ReactElement {
  const palette = TONE_CLASSES[tone];
  const sizeCls = size === 'md' ? 'size-[44px]' : 'size-[50px]';
  const iconSizeCls = size === 'md' ? 'text-lg' : 'text-xl';
  const normalizedIcon = iconClass.replace(/^ki-(?:filled|duotone|outline|solid)\s+/, '').trim();

  return (
    <div className={`relative ${sizeCls} shrink-0`} aria-hidden="true">
      <svg
        className={`w-full h-full ${palette.svg}`}
        fill="none"
        height="48"
        viewBox="0 0 44 48"
        width="44"
      >
        <path
          d="M16 2.4641C19.7128 0.320509 24.2872 0.320508 28 2.4641L37.6506 8.0359C41.3634 10.1795 43.6506 14.141 43.6506 18.4282V29.5718C43.6506 33.859 41.3634 37.8205 37.6506 39.9641L28 45.5359C24.2872 47.6795 19.7128 47.6795 16 45.5359L6.34937 39.9641C2.63655 37.8205 0.349365 33.859 0.349365 29.5718V18.4282C0.349365 14.141 2.63655 10.1795 6.34937 8.0359L16 2.4641Z"
          fill=""
        />
        <path
          d="M16.25 2.89711C19.8081 0.842838 24.1919 0.842837 27.75 2.89711L37.4006 8.46891C40.9587 10.5232 43.1506 14.3196 43.1506 18.4282V29.5718C43.1506 33.6804 40.9587 37.4768 37.4006 39.5311L27.75 45.1029C24.1919 47.1572 19.8081 47.1572 16.25 45.1029L6.59937 39.5311C3.04125 37.4768 0.849365 33.6803 0.849365 29.5718V18.4282C0.849365 14.3196 3.04125 10.5232 6.59937 8.46891L16.25 2.89711Z"
          stroke=""
        />
      </svg>
      <div className={`absolute inset-0 flex items-center justify-center ${palette.icon}`}>
        <i className={`ki-filled ${normalizedIcon} ${iconSizeCls}`} />
      </div>
    </div>
  );
}
