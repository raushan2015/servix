// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Box, FileText, FolderOpen, RefreshCw, SquareTerminal, Zap, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { BrandIcon } from '@/components/brand/brand-icon';
import { Card } from './card';
import { t } from '@/lib/i18n';

export type ServerAction = 'terminal' | 'details' | 'refresh';

/** Docker / VMs / Files open their pages; Terminal, System Details and Refresh act here (disabled in remote read-only mode). */
export function QuickActionsCard({
  onAction,
  refreshing,
  readOnly = false,
}: {
  onAction: (a: ServerAction) => void;
  refreshing: boolean;
  readOnly?: boolean;
}) {
  const tile =
    'flex h-[5.6rem] flex-col items-center justify-center gap-[0.45rem] rounded-[0.45rem] border border-line bg-panel-2/70 text-center text-[0.74rem] leading-[0.95rem] text-ink hover:border-brand/60 hover:bg-[#0b2442] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-line disabled:hover:bg-panel-2/70';
  const disabledTile =
    'flex h-[5.6rem] cursor-not-allowed flex-col items-center justify-center gap-[0.45rem] rounded-[0.45rem] border border-line bg-panel-2/40 text-center text-[0.74rem] leading-[0.95rem] text-muted opacity-45';
  const icon = (I: LucideIcon | 'docker') =>
    I === 'docker' ? <BrandIcon brand="docker" size="2rem" /> : <I className="h-[1.9rem] w-[1.9rem] text-brand-2" strokeWidth={1.6} />;
  const disabledHint = t('Read-only remote monitoring: this action is disabled on remote servers.');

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
        {readOnly ? (
          <button type="button" disabled title={disabledHint} className={disabledTile}>
            {icon(FolderOpen)} {t('Open Files')}
          </button>
        ) : (
          <Link href="/server/files" className={tile}>
            {icon(FolderOpen)} {t('Open Files')}
          </Link>
        )}
        <button
          type="button"
          disabled={readOnly}
          title={readOnly ? disabledHint : undefined}
          className={tile}
          onClick={() => onAction('terminal')}
        >
          {icon(SquareTerminal)} {t('Terminal / SSH')}
        </button>
        <button type="button" className={tile} onClick={() => onAction('details')}>
          {icon(FileText)} {t('System Details')}
        </button>
        <button
          type="button"
          disabled={readOnly || refreshing}
          title={readOnly ? disabledHint : undefined}
          className={tile}
          onClick={() => onAction('refresh')}
        >
          <RefreshCw className={`h-[1.9rem] w-[1.9rem] text-brand-2 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={1.6} />{' '}
          {refreshing ? t('Refreshing…') : t('Refresh Metrics')}
        </button>
      </div>
    </Card>
  );
}
