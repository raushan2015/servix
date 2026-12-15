// Author: RAUSHAN KUMAR CHAUDHARY
import type { StorageSummary } from '@servix/types';
import { Database, HardDrive, PieChart, Server, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { bytes, pct } from '../storage-format';
import { t } from '@/lib/i18n';

function Tile({ icon, tone, label, children }: { icon: ReactNode; tone: string; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-[0.9rem] rounded-card border border-line bg-panel px-[0.8rem]">
      <span className={`flex h-[3rem] w-[3rem] shrink-0 items-center justify-center rounded-[0.55rem] ${tone}`}>{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[0.76rem] text-ink">{label}</p>
        {children}
      </div>
    </div>
  );
}

const Bar = ({ value, color }: { value: number; color: string }) => (
  <span className="mt-[0.35rem] block h-[0.38rem] w-full max-w-[7rem] rounded-full bg-[#1d2f4a]">
    <span className="block h-full rounded-full" style={{ width: `${value}%`, background: color }} />
  </span>
);

const icon = 'h-[1.55rem] w-[1.55rem]';

/** Six totals across the top of the Storage page. */
export function StorageStats({ s }: { s?: StorageSummary }) {
  const usedPct = s ? pct(s.usedBytes, s.capacityBytes) : 0;
  const v = 'text-[1.3rem] leading-[1.7rem] font-semibold text-white';
  return (
    <div className="flex h-[5.5rem] gap-[0.75rem]">
      <Tile icon={<HardDrive className={`${icon} text-white`} />} tone="bg-[#1c5fd6]" label={t('Total Drives')}>
        <p className={v}>{s?.totalDrives ?? '—'}</p>
        <p className="truncate text-[0.72rem] text-link">
          {s ? t('{internal} Internal • {external} External', { internal: s.internal, external: s.external }) : ''}
        </p>
      </Tile>
      <Tile icon={<Database className={`${icon} text-[#7cc4ff]`} />} tone="bg-[#123a70]" label={t('Total Capacity')}>
        <p className={v}>{s ? bytes(s.capacityBytes) : '—'}</p>
      </Tile>
      <Tile icon={<PieChart className={`${icon} text-[#4fa3ff]`} />} tone="bg-[#10284a]" label={t('Used Space')}>
        <p className="text-[1.05rem] leading-[1.5rem] font-semibold text-white">
          {s ? bytes(s.usedBytes) : '—'} <span className="text-[0.8rem] font-normal text-ink">({usedPct}%)</span>
        </p>
        <Bar value={usedPct} color="#2f7bff" />
      </Tile>
      <Tile icon={<PieChart className={`${icon} text-green`} />} tone="bg-[#0f3a2c]" label={t('Free Space')}>
        <p className="text-[1.05rem] leading-[1.5rem] font-semibold text-white">
          {s ? bytes(s.freeBytes) : '—'} <span className="text-[0.8rem] font-normal text-ink">({100 - usedPct}%)</span>
        </p>
        <Bar value={100 - usedPct} color="#22c55e" />
      </Tile>
      <Tile icon={<Server className={`${icon} text-[#7cc4ff]`} />} tone="bg-[#1b4fb0]" label={t('Mounted Drives')}>
        <p className={v}>{s ? `${s.mounted} / ${s.mountable}` : '—'}</p>
      </Tile>
      <Tile icon={<ShieldCheck className={`${icon} text-green`} />} tone="bg-[#0f3a2c]" label={t('Healthy Drives')}>
        <p className={v}>{s ? `${s.healthy} / ${s.totalDrives}` : '—'}</p>
      </Tile>
    </div>
  );
}
