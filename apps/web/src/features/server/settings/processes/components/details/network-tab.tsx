// Author: RAUSHAN KUMAR CHAUDHARY
import type { ProcessSocket } from '@servix/types';
import { t } from '@/lib/i18n';

export function NetworkTab({ sockets, loading, error }: { sockets?: ProcessSocket[]; loading: boolean; error?: string }) {
  if (loading) return <p className="text-[0.78rem] text-ink-2">{t('Reading sockets…')}</p>;
  if (error) return <p className="text-[0.78rem] text-red">{error}</p>;
  if (!sockets?.length) return <p className="text-[0.78rem] text-ink-2">{t('This process has no network sockets.')}</p>;
  return (
    <table className="w-full text-[0.74rem]">
      <thead className="text-left text-ink-2">
        <tr>
          <th className="w-[3rem] font-normal">{t('Proto')}</th>
          <th className="font-normal">{t('Local')}</th>
          <th className="font-normal">{t('Remote')}</th>
          <th className="w-[5.5rem] font-normal">{t('State')}</th>
        </tr>
      </thead>
      <tbody>
        {sockets.map((s, i) => (
          <tr key={i} className="border-t border-line-soft">
            <td className="py-[0.15rem] text-white">{s.proto}</td>
            <td className="max-w-0 truncate font-mono text-ink" title={s.local}>
              {s.local}
            </td>
            <td className="max-w-0 truncate font-mono text-ink" title={s.remote}>
              {s.remote || '—'}
            </td>
            <td className={s.state === 'LISTEN' ? 'text-green' : s.state === 'ESTABLISHED' || s.state === 'CONNECTED' ? 'text-brand-2' : 'text-ink-2'}>{s.state}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
