// Author: RAUSHAN KUMAR CHAUDHARY
import type { StorageInfo } from '@servix/types';
import { Donut } from '@servix/ui';
import { bytes } from '../../files-format';
import { t } from '@/lib/i18n';

/** Filesystem that holds the current folder. */
export function StorageCard({ storage }: { storage?: StorageInfo }) {
  const pct = storage ? Math.round((storage.used / storage.total) * 100) : 0;
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.9rem] pt-[0.6rem]">
      <h2 className="text-[0.88rem] font-semibold text-white">{t('Storage Information')}</h2>
      {storage && (
        <div className="mt-[0.5rem] flex flex-1 gap-[1rem]">
          <div className="min-w-0 flex-1 text-[0.72rem]">
            <div className="flex items-start justify-between">
              <p className="text-ink-2">
                {t('Mounted Path')}
                <span className="block font-mono text-[0.72rem] text-white">{storage.mount}</span>
              </p>
              <span className="rounded-[0.3rem] border border-line-strong px-[0.4rem] text-[0.66rem] text-ink">{t('{pct}% Used', { pct })}</span>
            </div>
            <span className="mt-[0.4rem] block h-[0.4rem] rounded-full bg-[#1d2f4a]">
              <span className="block h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
            </span>
            <p className="mt-[0.3rem] text-[0.8rem] text-white">
              {bytes(storage.used)} / {bytes(storage.total)}
            </p>
            <dl className="mt-[0.3rem] space-y-[0.1rem]">
              {(
                [
                  ['Used Space', storage.used, 'bg-green'],
                  ['Free Space', storage.free, 'bg-ink-2'],
                  ['Total Space', storage.total, 'bg-subtle'],
                ] as const
              ).map(([k, v, dot]) => (
                <div key={k} className="flex items-center justify-between">
                  <dt className="flex items-center gap-[0.35rem] text-ink-2">
                    <span className={`h-[0.45rem] w-[0.45rem] rounded-full ${dot}`} /> {k}
                  </dt>
                  <dd className="text-ink">{bytes(v)}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex flex-col items-center">
            <Donut className="h-[5.2rem] w-[5.2rem]" thickness={16} segments={[{ value: storage.used, color: '#2f84fc', label: t('Used') }, { value: storage.total - storage.used, color: '#8b9bb5', label: t('Free') }]}>
              <span className="text-center leading-[1rem]">
                <span className="block text-[0.95rem] font-bold text-white">{pct}%</span>
                <span className="block text-[0.6rem] text-ink-2">{t('Used')}</span>
              </span>
            </Donut>
          </div>
        </div>
      )}
    </section>
  );
}
