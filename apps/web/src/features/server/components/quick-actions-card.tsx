'use client';

import { Box, FileText, FolderOpen, RefreshCw, SquareTerminal, Zap, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { BrandIcon } from '@/components/brand/brand-icon';
import { Card } from './card';
import { t } from '@/lib/i18n';

export type ServerAction = 'terminal' | 'details' | 'refresh';

/** Docker / VMs / Files open their pages; Terminal, System Details and Refresh act here. */
export function QuickActionsCard({ onAction, refreshing }: { onAction: (a: ServerAction) => void; refreshing: boolean }) {
  const tile = 'flex h-[5.6rem] flex-col items-center justify-center gap-[0.45rem] rounded-[0.45rem] border border-line bg-panel-2/70 text-center text-[0.74rem] leading-[0.95rem] text-ink hover:border-brand/60 hover:bg-[#0b2442]';
  const icon = (I: LucideIcon | 'docker') => (I === 'docker' ? <BrandIcon brand="docker" size="2rem" /> : <I className="h-[1.9rem] w-[1.9rem] text-brand-2" strokeWidth={1.6} />);
  return (
    <Card icon={Zap} title={t('Quick Actions')} onMore={() => onAction('details')}>
      <div className="mt-[0.6rem] grid flex-1 grid-cols-3 lg:grid-cols-6 gap-[0.5rem] pb-[0.65rem]">
        <Link href="/server/docker" className={tile}>
          {icon('docker')} {t('Open Docker')}
        </Link>
        <Link href="/server/vms" className={tile}>
          {icon(Box)}
          <span>
            {t('Open')}
            <br />
            {t('Virtual Machines')}
          </span>
        </Link>
        <Link href="/server/files" className={tile}>
          {icon(FolderOpen)} {t('Open Files')}
        </Link>
        <button type="button" className={tile} onClick={() => onAction('terminal')}>
          {icon(SquareTerminal)} {t('Terminal / SSH')}
        </button>
        <button type="button" className={tile} onClick={() => onAction('details')}>
          {icon(FileText)} {t('System Details')}
        </button>
        <button type="button" className={tile} disabled={refreshing} onClick={() => onAction('refresh')}>
          <RefreshCw className={`h-[1.9rem] w-[1.9rem] text-brand-2 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={1.6} /> {refreshing ? t('Refreshing…') : t('Refresh Metrics')}
        </button>
      </div>
    </Card>
  );
}
