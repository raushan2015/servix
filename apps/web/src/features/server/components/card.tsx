// Author: RAUSHAN KUMAR CHAUDHARY
import { ChevronRight, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';

/** Server dashboard card: icon + title, optional chevron link, body. */
export function Card({
  icon: Icon,
  title,
  href,
  onMore,
  action,
  children,
  className,
}: {
  icon: LucideIcon;
  title: string;
  href?: string;
  /** Chevron that opens more detail in place (System Details). */
  onMore?: () => void;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`flex min-h-0 min-w-0 flex-col rounded-card border border-line bg-panel px-[0.9rem] pt-[0.65rem] ${className ?? ''}`}>
      <header className="flex shrink-0 items-center gap-[0.6rem]">
        <Icon className="h-[1.15rem] w-[1.15rem] text-brand-2" strokeWidth={1.9} />
        <h2 className="text-[0.98rem] font-semibold text-white">{title}</h2>
        <span className="ml-auto flex items-center gap-[0.6rem]">
          {action}
          {onMore && (
            <button type="button" onClick={onMore} aria-label={t('More about {title}', { title })} className="text-ink-2 hover:text-white">
              <ChevronRight className="h-[1.05rem] w-[1.05rem]" />
            </button>
          )}
          {href && (
            <Link href={href} aria-label={t('Open {title}', { title })} className="inline-flex items-center justify-center text-ink-2 hover:text-white">
              <ChevronRight className="h-[1.05rem] w-[1.05rem]" />
            </Link>
          )}
        </span>
      </header>
      {children}
    </section>
  );
}

export function Dot({ tone }: { tone: 'green' | 'amber' | 'red' | 'gray' }) {
  const c = { green: 'bg-green', amber: 'bg-amber', red: 'bg-red', gray: 'bg-subtle' }[tone];
  return <span className={`inline-block h-[0.55rem] w-[0.55rem] rounded-full ${c}`} />;
}
