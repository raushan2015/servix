// Author: RAUSHAN KUMAR CHAUDHARY
import type { StoragePartition } from '@servix/types';
import { SelectInput } from '@/components/form/fields';
import { bytes, fsLabel, pct } from '../storage-format';
import { Panel } from './panel';
import { t } from '@/lib/i18n';

function Donut({ value }: { value: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 120 120" className="h-[7.4rem] w-[7.4rem] shrink-0" role="img" aria-label={t('{value}% used', { value })}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#3a4f73" strokeWidth="13" />
      <circle cx="60" cy="60" r={r} fill="none" stroke="#1fc7c1" strokeWidth="13" strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 60 60)" />
      <text x="60" y="62" textAnchor="middle" className="fill-white text-[21px] font-bold">
        {value}%
      </text>
      <text x="60" y="80" textAnchor="middle" className="fill-[#c9d6ea] text-[11px]">
        {t('Used')}
      </text>
    </svg>
  );
}

/** Used / free of one mounted filesystem, picked from the drive's mounted partitions. */
export function DiskUsageCard({ mounted, value, onChange }: { mounted: StoragePartition[]; value: StoragePartition | null; onChange: (path: string) => void }) {
  const used = value?.usedBytes ?? 0;
  const total = used + (value?.freeBytes ?? 0);
  const v = pct(used, total);
  const row = (color: string, label: string, n: number) => (
    <li className="flex items-center gap-[0.5rem] text-[0.78rem]">
      <span className="h-[0.65rem] w-[0.65rem] shrink-0 rounded-full" style={{ background: color }} />
      <span className="text-ink">{label}</span>
      <span className="ml-auto text-white">{bytes(n)}</span>
    </li>
  );
  return (
    <Panel
      title={t('Disk Usage')}
      right={
        mounted.length ? (
          <SelectInput aria-label={t('Filesystem')} value={value?.path ?? ''} onChange={(e) => onChange(e.target.value)} className="!h-[1.9rem] w-[8.2rem] !px-[0.55rem] !text-[0.76rem]">
            {mounted.map((p) => (
              <option key={p.path} value={p.path}>
                {p.mountPoint} ({p.name} - {fsLabel(p.mountedFs ?? p.fsType)})
              </option>
            ))}
          </SelectInput>
        ) : undefined
      }
    >
      {value ? (
        <div className="flex flex-1 items-center gap-[1rem] px-[0.85rem] pb-[0.6rem]">
          <Donut value={v} />
          <ul className="min-w-0 flex-1 space-y-[0.6rem]">
            {row('#1fc7c1', t('Used Space'), used)}
            {row('#2f7bff', t('Free Space'), value.freeBytes ?? 0)}
            {row('#8190ad', t('Total Space'), total)}
          </ul>
        </div>
      ) : (
        <p className="px-[0.85rem] text-[0.8rem] text-ink-2">{t('Nothing on this drive is mounted.')}</p>
      )}
    </Panel>
  );
}
