// Author: RAUSHAN KUMAR CHAUDHARY
import type { SettingsOverview } from '@servix/types';
import { t } from '@/lib/i18n';

const duration = (s: number) => {
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m` : `${m}m`;
};

/** Version, environment, tenant, database, server time (org timezone), API uptime. */
export function SystemInfoCard({ data }: { data?: SettingsOverview }) {
  const i = data?.info;
  const time = i && new Intl.DateTimeFormat('en-US', { timeZone: i.timezone, month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(i.serverTime)).replace(',', '').replace(/, (\d)/, ' $1');
  const rows: [string, string | undefined][] = [
    ['Version', i?.version],
    ['Environment', i?.environment],
    ['Tenant', i?.tenant],
    ['Database', i?.database],
    ['Server Time', time],
    ['Uptime', i && duration(i.uptimeSeconds)],
  ];
  return (
    <section className="rounded-card border border-line bg-panel px-[1rem] pt-[0.85rem] pb-[0.7rem]">
      <h2 className="text-[0.95rem] font-semibold text-white">{t('System Information')}</h2>
      <dl className="mt-[0.55rem] space-y-[0.42rem]">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[7.4rem_minmax(0,1fr)] text-[0.78rem]">
            <dt className="text-ink-2">{k}</dt>
            <dd className="truncate text-ink">{v ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
