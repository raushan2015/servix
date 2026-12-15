// Author: RAUSHAN KUMAR CHAUDHARY
import type { BootSummary } from '@servix/types';
import { Clock3, HardDrive, Power, SquareStack } from 'lucide-react';
import { StatTile } from '@/features/server/settings/components/stat-tile';
import { bytes, shortDate, uptimeLong } from '@/features/server/settings/settings-format';
import { TuxIcon } from './tux-icon';
import { t } from '@/lib/i18n';

/** Current kernel, boot mode, default entry, boot partition and uptime. */
export function BootStats({ s }: { s?: BootSummary }) {
  const sb = s?.secureBoot;
  return (
    <div className="grid lg:h-[5.2rem] shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[13.1rem_12.7rem_12.7rem_13.75rem_minmax(0,1fr)] gap-[0.6rem]">
      <StatTile icon={TuxIcon} label={t('Current Kernel')} value={s?.kernel ?? '—'} sub={s?.osName ?? ''} />
      <StatTile
        icon={Power}
        label={t('Boot Mode')}
        value={s ? (s.bootMode === 'uefi' ? 'UEFI' : 'Legacy BIOS') : '—'}
        sub={s ? <>{t('Secure Boot:')} {sb == null ? <span className="text-ink-2">{t('Unknown')}</span> : <span className={sb ? 'text-green' : 'text-amber'}>{sb ? t('Enabled') : t('Disabled')}</span>}</> : ''}
      />
      <StatTile icon={SquareStack} label={t('Default Boot Entry')} value={s?.defaultEntry?.title ?? (s ? 'Unknown' : '—')} sub={s?.defaultEntry?.kernel ?? (s ? s.bootloader : '')} />
      <StatTile icon={HardDrive} label={t('Boot Partition')} value={s?.bootPartition?.device ?? '—'} sub={s?.bootPartition ? `${bytes(s.bootPartition.size)} (${s.bootPartition.fsType.toUpperCase()})` : ''} />
      <StatTile icon={Clock3} label={t('System Uptime')} value={s ? uptimeLong(s.uptimeSeconds) : '—'} sub={s ? t('Since {v1}', { v1: shortDate(s.bootedAt) }) : ''} />
    </div>
  );
}
