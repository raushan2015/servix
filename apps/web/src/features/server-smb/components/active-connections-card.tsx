// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbConnection } from '@servix/types';
import { Laptop } from 'lucide-react';
import { useNow } from '@/lib/use-now';
import { t } from '@/lib/i18n';

export const since = (iso: string | null, now: Date | null) => {
  if (!iso || !now) return '—';
  const m = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
  return m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`;
};

/** Live client sessions; Disconnect ends one. */
export function ActiveConnectionsCard({ connections, onDisconnect, onViewAll, max = 2 }: { connections: SmbConnection[]; onDisconnect: (c: SmbConnection) => void; onViewAll: () => void; max?: number }) {
  const now = useNow();
  const th = 'pb-[0.3rem] text-left text-[0.76rem] font-normal text-ink';
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.85rem] pt-[0.7rem] pb-[0.4rem]">
      <header className="flex items-center">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('Active Connections ({length})', { length: connections.length })}</h2>
        <button type="button" onClick={onViewAll} className="ml-auto text-[0.82rem] text-link hover:underline">
          {t('View All')}
        </button>
      </header>
      <table className="mt-[0.45rem] w-full table-fixed text-[0.8rem]">
        <thead>
          <tr className="border-b border-line">
            <th className={th}>{t('User')}</th>
            <th className={th}>{t('IP Address')}</th>
            <th className={th}>{t('Device')}</th>
            <th className={th}>{t('Connected Since')}</th>
            <th className={`${th} w-[6.3rem]`}>{t('Actions')}</th>
          </tr>
        </thead>
        <tbody>
          {!connections.length && (
            <tr>
              <td colSpan={5} className="py-[0.5rem] text-ink-2">
                {t('No one is connected.')}
              </td>
            </tr>
          )}
          {connections.slice(0, max).map((c) => (
            <tr key={c.pid} className="h-[1.75rem]">
              <td className="truncate text-white">{c.user}</td>
              <td className="truncate text-white">{c.ip}</td>
              <td className="truncate text-white" title={`${c.machine}${c.protocol ? ` · ${c.protocol}` : ''}${c.shares.length ? ` · ${c.shares.join(', ')}` : ''}`}>
                <span className="flex items-center gap-[0.35rem]">
                  <Laptop className="h-[0.85rem] w-[0.85rem] shrink-0 text-ink-2" /> <span className="truncate">{c.machine === c.ip ? (c.protocol ?? t('SMB client')) : c.machine}</span>
                </span>
              </td>
              <td className="truncate text-white">{since(c.connectedAt, now)}</td>
              <td>
                <button type="button" onClick={() => onDisconnect(c)} className="rounded-[0.3rem] border border-red/50 bg-red/15 px-[0.55rem] py-[0.1rem] text-[0.76rem] text-red hover:bg-red/25">
                  {t('Disconnect')}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
