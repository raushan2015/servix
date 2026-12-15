// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostProcess } from '@servix/types';
import { t } from '@/lib/i18n';

export function ChildrenTab({ kids, onSelect }: { kids: HostProcess[]; onSelect: (pid: number) => void }) {
  if (!kids.length) return <p className="text-[0.78rem] text-ink-2">{t('No child processes.')}</p>;
  return (
    <table className="w-full text-[0.74rem]">
      <thead className="text-left text-ink-2">
        <tr>
          <th className="w-[3.5rem] font-normal">{t('PID')}</th>
          <th className="w-[4.5rem] font-normal">{t('User')}</th>
          <th className="w-[3rem] font-normal">{t('CPU')}</th>
          <th className="font-normal">{t('Command')}</th>
        </tr>
      </thead>
      <tbody>
        {kids.map((c) => (
          <tr key={c.pid} className="border-t border-line-soft">
            <td className="py-[0.15rem]">
              <button type="button" onClick={() => onSelect(c.pid)} className="text-link hover:underline">
                {c.pid}
              </button>
            </td>
            <td className="text-ink">{c.user}</td>
            <td className="text-green">{c.cpuPct.toFixed(1)}</td>
            <td className="max-w-0 truncate text-ink" title={c.command}>
              {c.command}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
