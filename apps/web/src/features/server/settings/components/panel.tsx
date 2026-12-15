// Author: RAUSHAN KUMAR CHAUDHARY
import type { LucideProps } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { IconTile } from './icon-tile';

/** A Settings card: icon tile, title and subtitle on the left, actions on the right, then the body. */
export function Panel({
  icon,
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName,
  compact,
  tight,
}: {
  icon?: ComponentType<LucideProps>;
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Smaller icon and title (bottom-row cards). */
  compact?: boolean;
  /** Smaller icon and spacing, full-size title (dense pages such as System). */
  tight?: boolean;
}) {
  return (
    <section className={`flex min-h-0 min-w-0 flex-col rounded-card border border-line bg-panel ${className ?? ''}`}>
      {(title || icon) && (
        <header className={`flex shrink-0 items-center gap-[0.7rem] ${compact || tight ? 'px-[0.7rem] pt-[0.5rem]' : 'px-[0.8rem] pt-[0.65rem]'}`}>
          {icon && <IconTile icon={icon} size={compact || tight ? 'sm' : 'md'} />}
          <div className="min-w-0 flex-1 max-lg:basis-[9.5rem]">
            <h2 className={`truncate font-semibold text-white ${compact ? 'text-[0.84rem]' : 'text-[0.95rem]'}`}>{title}</h2>
            {subtitle && <p className={`truncate text-ink-2 max-lg:whitespace-normal ${compact ? 'text-[0.66rem]' : 'text-[0.72rem]'}`}>{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-[0.45rem]">{actions}</div>}
        </header>
      )}
      <div className={`flex min-h-0 flex-1 flex-col ${bodyClassName ?? ''}`}>{children}</div>
    </section>
  );
}
