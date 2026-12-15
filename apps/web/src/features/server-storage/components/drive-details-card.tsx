// Author: RAUSHAN KUMAR CHAUDHARY
import type { StorageDriveDetail } from '@servix/types';
import { Pencil } from 'lucide-react';
import { bytes, driveTitle } from '../storage-format';
import { Panel } from './panel';
import { StatusDot } from './status-dot';
import { t } from '@/lib/i18n';

const HEALTH = { good: ['green', 'Healthy'], warning: ['amber', 'Warning'], failing: ['red', 'Failing'], unknown: ['gray', 'Unknown'] } as const;

/** Drive chip icon (SSD / HDD / NVMe / USB). */
function DriveIcon({ label }: { label: string }) {
  return (
    <span className="flex h-[3.6rem] w-[3rem] shrink-0 flex-col items-center justify-center rounded-[0.4rem] border-2 border-[#8aa0c2] bg-[#1a2a44]">
      <span className="text-[0.72rem] font-bold text-white">{label}</span>
      <span className="mt-[0.35rem] h-[0.3rem] w-[1.4rem] rounded-full bg-[#8aa0c2]/70" />
    </span>
  );
}

/** Identity, health and key facts of the selected drive. */
export function DriveDetailsCard({ drive, onEdit }: { drive?: StorageDriveDetail; onEdit: () => void }) {
  const s = drive?.smart;
  const [tone, label] = HEALTH[drive?.health ?? 'unknown'];
  const facts: [string, string][] = drive
    ? [
        ['Type', drive.typeLabel],
        ['Interface', drive.interface],
        ['Capacity', bytes(drive.sizeBytes)],
        ['Partition Table', drive.partitionTable?.toUpperCase().replace('DOS', 'MBR') ?? 'None'],
        ['Power On Hours', s?.powerOnHours != null ? s.powerOnHours.toLocaleString() : '—'],
        ['Temperature', s?.temperatureC != null ? `${s.temperatureC} °C` : '—'],
      ]
    : [];
  return (
    <Panel
      title={t('Drive Details')}
      right={
        <button type="button" disabled={!drive} onClick={onEdit} className="flex h-[1.9rem] items-center gap-[0.35rem] rounded-[0.35rem] border border-line-strong px-[0.6rem] text-[0.76rem] text-ink hover:border-brand/60 disabled:opacity-40">
          <Pencil className="h-[0.8rem] w-[0.8rem]" /> {t('Edit')}
        </button>
      }
    >
      {drive ? (
        <div className="flex flex-1 flex-col px-[0.85rem] pb-[0.7rem]">
          <div className="flex items-center gap-[0.8rem] rounded-[0.45rem] bg-[#0b1d36] px-[0.7rem] py-[0.55rem]">
            <DriveIcon label={drive.kind === 'nvme' ? t('NVMe') : drive.kind === 'hdd' ? 'HDD' : drive.kind === 'usb' ? 'USB' : drive.kind === 'virtual' ? 'IMG' : 'SSD'} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[1.1rem] font-semibold text-white">{drive.path}</p>
              <p className="truncate text-[0.82rem] text-ink" title={driveTitle(drive)}>
                {driveTitle(drive)}
              </p>
              <p className="truncate text-[0.78rem] text-ink-2">{drive.serial ?? '—'}</p>
            </div>
            <span className="shrink-0 rounded-full border border-current/30 bg-current/10 px-[0.6rem] py-[0.15rem] text-[0.76rem]">
              <StatusDot tone={tone}>{label}</StatusDot>
            </span>
          </div>
          <dl className="mt-[0.7rem] grid grid-cols-[5.6rem_minmax(0,1fr)_5.9rem_minmax(0,1fr)] max-lg:min-w-[26rem] gap-x-[0.35rem] gap-y-[0.45rem] text-[0.76rem]">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-ink-2">{k}</dt>
                <dd className="truncate text-white" title={v}>
                  {v}
                </dd>
              </div>
            ))}
            <dt className="text-ink-2">{t('Serial Number')}</dt>
            <dd className="lg:col-span-3 truncate text-white">{drive.serial ?? '—'}</dd>
          </dl>
        </div>
      ) : (
        <p className="px-[0.85rem] text-[0.8rem] text-ink-2">{t('Select a drive.')}</p>
      )}
    </Panel>
  );
}
