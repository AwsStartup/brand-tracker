import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Badge as MetronicBadge } from '@/components/ui/badge';
import { Button as MetronicButton } from '@/components/ui/button';
import { Tooltip as MetronicTooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Tooltip as TooltipPrimitive } from 'radix-ui';

type ModuleButtonProps = Omit<ComponentProps<typeof MetronicButton>, 'size' | 'variant' | 'color'> & {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'ghost' | 'outline' | 'soft' | 'solid';
  color?: 'neutral' | 'accent' | 'danger';
  loading?: boolean;
  startIcon?: ReactNode;
};

export function Button({
  children, color, variant = 'outline', size = 'md', loading, disabled, startIcon, ...props
}: ModuleButtonProps) {
  const displayVariant = color === 'danger' ? 'destructive'
    : variant === 'solid' ? 'primary'
    : variant === 'soft' ? 'secondary' : variant;

  return (
    <MetronicButton
      variant={displayVariant}
      size={size === 'xs' ? 'sm' : size}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <LoaderCircle className="animate-spin motion-reduce:animate-none" size={15} aria-hidden="true" /> : startIcon}
      {children}
    </MetronicButton>
  );
}

export function IconButton({ children, ...props }: ModuleButtonProps) {
  return <Button mode="icon" {...props}>{children}</Button>;
}

type ModuleBadgeProps = Omit<ComponentProps<typeof MetronicBadge>, 'shape' | 'color'> & {
  color?: 'primary' | 'secondary' | 'tertiary' | 'accent';
  shape?: 'pill';
};

export function Badge({ color, shape, className, ...props }: ModuleBadgeProps) {
  const emphasis = color === 'primary' || color === 'accent';
  return (
    <MetronicBadge
      variant="outline"
      className={[
        shape === 'pill' && 'rounded-full',
        emphasis && 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-950 dark:text-blue-200',
        className,
      ].filter(Boolean).join(' ')}
      {...props}
    />
  );
}

export function Tooltip({
  children, content, side, container,
}: {
  children: ReactElement;
  content: string;
  side?: ComponentProps<typeof TooltipContent>['side'];
  container?: HTMLElement | null;
}) {
  return (
    <MetronicTooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipPrimitive.Portal container={container ?? undefined}>
        <TooltipContent side={side}>{content}</TooltipContent>
      </TooltipPrimitive.Portal>
    </MetronicTooltip>
  );
}
