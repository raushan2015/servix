// Author: RAUSHAN KUMAR CHAUDHARY
import { t } from '@/lib/i18n';

/** Entries per hour over the last day. */
export function LogVolumeCard({ hourly, at }: { hourly?: number[]; at?: string }) {
  const end = at ? Date.parse(at) : null;
  const bars = hourly ?? new Array<number>(24).fill(0);
  const max = Math.max(1, ...bars);
  return (
    <div className="flex min-w-0 flex-col rounded-card border border-line bg-panel px-[0.8rem] pt-[0.5rem] pb-[0.35rem]">
      <p className="text-[0.8rem] text-white">{t('Log Volume (24h)')}</p>
      <div className="mt-[0.3rem] flex min-h-0 flex-1 flex-nowrap items-end gap-[0.12rem] max-lg:h-[4.5rem] max-lg:flex-none border-l border-line-strong pl-[0.2rem]" role="img" aria-label={t('Log entries per hour, last 24 hours')}>
        {bars.map((v, i) => (
          <span key={i} title={t('{v} entries', { v })} className="flex-1 rounded-t-[0.1rem] bg-gradient-to-t from-[#1446c9] to-[#2f84fc]" style={{ height: `${Math.max(4, (v / max) * 100)}%` }} />
        ))}
      </div>
      <div className="mt-[0.2rem] flex justify-between text-[0.64rem] text-ink-2">
        {[24, 18, 12, 6, 0].map((back) => (
          <span key={back}>{end == null ? '' : `${new Date(end - back * 3_600_000).toLocaleTimeString('en-GB', { hour: '2-digit', hourCycle: 'h23' }).slice(0, 2)}:00`}</span>
        ))}
      </div>
    </div>
  );
}
