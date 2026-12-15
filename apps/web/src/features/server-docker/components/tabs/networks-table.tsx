// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetworkItem } from '@servix/types';
import { DeleteButton, TD, TH } from './row-actions';
import { t } from '@/lib/i18n';

export function NetworksTable({ items, onRemove }: { items: NetworkItem[]; onRemove: (n: NetworkItem) => void }) {
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-auto max-lg:max-h-[32rem]">
      <table className="w-full text-[0.78rem] max-lg:whitespace-nowrap">
        <thead>
          <tr>
            {['Name', 'Driver', 'Scope', 'Subnet', 'Gateway', 'Containers', ''].map((h) => (
              <th key={h} className={TH}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((n) => (
            <tr key={n.id} className="hover:bg-white/[0.03]">
              <td className={`${TD} text-white`}>
                {n.name} {n.internal && <span className="ml-[0.3rem] text-[0.66rem] text-amber">{t('internal')}</span>}
              </td>
              <td className={`${TD} text-ink-2`}>{n.driver}</td>
              <td className={`${TD} text-ink-2`}>{n.scope}</td>
              <td className={`${TD} font-mono text-[0.72rem] text-ink`}>{n.subnet ?? '—'}</td>
              <td className={`${TD} font-mono text-[0.72rem] text-ink`}>{n.gateway ?? '—'}</td>
              <td className={`${TD} text-ink`}>{n.containers}</td>
              <td className={`${TD} max-lg:sticky max-lg:right-0 max-lg:bg-panel`}>
                <DeleteButton label={t('Remove network {name}', { name: n.name })} disabled={['bridge', 'host', 'none'].includes(n.name) || n.containers > 0} onClick={() => onRemove(n)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
