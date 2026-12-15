// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbStorage } from '@servix/types';
import { bytes, pct } from '../smb-format';
import { t } from '@/lib/i18n';

function Ring({ value }: { value: number }) {
  const r = 40;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 100 100" className="h-[6rem] w-[6rem] shrink-0" role="img" aria-label={t('{value}% used', { value })}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="#1d3558" strokeWidth="12" />
      <circle cx="50" cy="50" r={r} fill="none" stroke="#2f9bff" strokeWidth="12" strokeDasharray={`${Math.max(value, 1) / 100 * c} ${c}`} transform="rotate(-90 50 50)" />
      <text x="50" y="50" textAnchor="middle" className="fill-white text-[17px] font-bold">
        {value}%
      </text>
      <text x="50" y="66" textAnchor="middle" className="fill-[#c9d6ea] text-[10px]">
        {t('Used')}
      </text>
    </svg>
  );
}

/** How much of its filesystem the selected share takes. */
export function StorageUsageCard({ storage }: { storage?: SmbStorage }) {
  const used = storage?.usedBytes ?? 0;
  const total = storage?.totalBytes ?? 0;
  const v = pct(used, total);
  const row = (color: string, label: string, n: number | null) => (
    <li className="flex items-center gap-[0.5rem]">
      <span className="h-[0.6rem] w-[0.6rem] rounded-full" style={{ background: color }} />
      <span className="text-ink">{label}</span>
      <span className="ml-auto text-white">{bytes(n)}</span>
    </li>
  );
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.85rem] pt-[0.7rem] pb-[0.5rem]">
      <h2 className="text-[0.98rem] font-semibold text-white">{t('Storage Usage')}</h2>
      {storage ? (
        <div className="flex flex-1 items-center gap-[1rem]">
          <div className="min-w-0 flex-1">
            <p className="text-[1.15rem] font-semibold text-white">
              {storage.usedBytes == null ? t('Measuring…') : bytes(used, 1)} <span className="text-[0.95rem] font-normal text-ink">/ {bytes(total)} ({v}%)</span>
            </p>
            <span className="mt-[0.35rem] block h-[0.45rem] rounded-full bg-[#1d2f4a]">
              <span className="block h-full rounded-full bg-brand" style={{ width: `${v}%` }} />
            </span>
            <ul className="mt-[0.55rem] space-y-[0.2rem] text-[0.78rem]">
              {row('#2f9bff', t('Used Space'), storage.usedBytes)}
              {row('#475569', t('Free Space'), storage.freeBytes)}
              {row('#94a3b8', t('Total Space'), total)}
            </ul>
          </div>
          <Ring value={v} />
        </div>
      ) : (
        <p className="mt-[0.4rem] text-[0.8rem] text-ink-2">{t('Select a share.')}</p>
      )}
    </section>
  );
}
