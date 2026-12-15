// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostDisk } from '@servix/types';
import { HardDrive } from 'lucide-react';
import { bytes } from '../server-format';
import { t } from '@/lib/i18n';

const TITLE: Record<HostDisk['kind'], string> = { get hdd() { return t('HDD Storage'); }, get ssd() { return t('SSD (SATA)'); }, get nvme() { return t('NVMe SSD'); }, get usb() { return t('USB Drive'); }, get other() { return t('Disk'); } };
const BAR: Record<HostDisk['kind'], string> = { hdd: 'bg-brand-2', ssd: 'bg-purple', nvme: 'bg-green', usb: 'bg-amber', other: 'bg-brand' };

export function DiskCard({ disk, index, total }: { disk: HostDisk; index: number; total: number }) {
  const pct = disk.capacity ? Math.round(((disk.used ?? 0) / disk.capacity) * 100) : null;
  const title = disk.kind === 'ssd' && disk.interface !== 'SATA' ? `SSD (${disk.interface})` : TITLE[disk.kind];
  const rows: [string, React.ReactNode][] = [
    ['Health', <span key="h" className={`flex flex-nowrap items-center gap-[0.3rem] ${disk.health === 'ok' ? 'text-green' : disk.health === 'critical' ? 'text-red' : 'text-ink-2'}`}>● {disk.healthText}</span>],
    ['Temperature', <span key="t" className={disk.temperatureC != null && disk.temperatureC >= 55 ? 'text-amber' : 'text-green'}>{disk.temperatureC == null ? '—' : `${disk.temperatureC}°C`}</span>],
    ['Interface', disk.interface],
    ['Filesystem', disk.filesystem ?? 'Not mounted'],
    ['Mount Point', disk.mountPoint ?? '—'],
  ];
  return (
    <article className="flex min-w-0 flex-col rounded-[0.5rem] border border-line bg-panel-2/60 px-[0.75rem] pt-[0.55rem] pb-[0.4rem]">
      <div className="flex flex-nowrap items-start gap-[0.7rem]">
        <span className="flex h-[2.6rem] w-[2.4rem] shrink-0 items-center justify-center rounded-[0.35rem] bg-gradient-to-b from-[#dfe6ef] to-[#98a4b3] text-[#2a3440]">
          <HardDrive className="h-[1.4rem] w-[1.4rem]" />
        </span>
        <div className="min-w-0 flex-1 leading-[1.15rem]">
          <p className="text-[0.84rem] font-semibold text-white">{title}</p>
          <p className="truncate text-[0.78rem] text-ink" title={disk.model ?? disk.name}>
            {disk.model ?? disk.name} <span className="text-ink-2">{t('· /dev/{name}', { name: disk.name })}</span>
          </p>
          <p className="text-[0.78rem] text-ink">{bytes(disk.size)}</p>
        </div>
        <span className="shrink-0 rounded-[0.3rem] border border-line-strong px-[0.4rem] text-[0.72rem] text-ink" title={t('Disk {v1} of {total}', { v1: index + 1, total })}>
          {index + 1} / {total}
        </span>
      </div>
      <p className="mt-[-0.2rem] text-right text-[0.8rem] text-white">
        {disk.used != null ? bytes(disk.used) : '—'} {pct != null && <span className="text-ink-2">({pct}%)</span>}
      </p>
      <span className="mt-[0.3rem] block h-[0.55rem] rounded-full bg-[#1d2f4a]">
        <span className={`block h-full rounded-full ${BAR[disk.kind]}`} style={{ width: `${pct ?? 0}%` }} />
      </span>
      <dl className="mt-[0.4rem] text-[0.7rem] leading-[1rem]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-nowrap justify-between gap-[0.5rem]">
            <dt className="text-ink-2">{k}</dt>
            <dd className="truncate text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
