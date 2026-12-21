// Author: RAUSHAN KUMAR CHAUDHARY
import { House, Layers, Server, SlidersHorizontal, Zap } from 'lucide-react';
import Link from 'next/link';
import { t } from '@/lib/i18n';
import { sections, type SimplePage } from './model';

const icons = { home: House, servers: Server, tasks: Zap, apps: Layers, sharing: SlidersHorizontal };

export function ComputeNavigation({ page, compact = false }: { page: SimplePage; compact?: boolean }) {
  const labels = sections(t);
  const shortLabels = { ...labels, servers: t('Servers'), tasks: t('Tasks'), sharing: t('Sharing') };
  return (
    <nav aria-label={t('Compute sections')} className={compact
      ? 'sticky bottom-0 z-10 mt-5 grid grid-cols-5 border-t border-line bg-topbar py-2 lg:hidden'
      : 'hidden flex-wrap gap-2 border-b border-line pb-3 lg:flex'}>
      {(Object.keys(icons) as SimplePage[]).map(id => {
        const Icon = icons[id];
        return (
          <Link key={id} href={id === 'home' ? '/compute' : `/compute/${id}`}
            aria-label={labels[id]} aria-current={id === page ? 'page' : undefined}
            className={compact
              ? 'flex min-h-12 flex-col items-center justify-center gap-1 text-center text-xs aria-[current=page]:text-brand-2'
              : 'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold hover:bg-white/5 aria-[current=page]:bg-nav-pill aria-[current=page]:text-brand-2'}>
            <Icon className="size-5" />{compact ? shortLabels[id] : labels[id]}
          </Link>
        );
      })}
    </nav>
  );
}
