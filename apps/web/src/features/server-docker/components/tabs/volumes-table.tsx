// Author: RAUSHAN KUMAR CHAUDHARY
import type { VolumeItem } from '@servix/types';
import { size } from '../../docker-format';
import { DeleteButton, TD, TH } from './row-actions';
import { t } from '@/lib/i18n';

export function VolumesTable({ items, onRemove }: { items: VolumeItem[]; onRemove: (v: VolumeItem) => void }) {
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-auto max-lg:max-h-[32rem]">
      <table className="w-full text-[0.78rem] max-lg:whitespace-nowrap">
        <thead>
          <tr>
            {['Name', 'Driver', 'Size', 'Used by', 'Mounted at', ''].map((h) => (
              <th key={h} className={TH}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((v) => (
            <tr key={v.name} className="hover:bg-white/[0.03]">
              <td className={`${TD} max-w-[16rem] truncate text-white`} title={v.name}>
                {v.name}
              </td>
              <td className={`${TD} text-ink-2`}>{v.driver}</td>
              <td className={`${TD} text-ink`}>{v.size == null ? '—' : size(v.size)}</td>
              <td className={`${TD} text-ink-2`}>{v.usedBy.map((u) => u.container).join(', ') || 'unused'}</td>
              <td className={`${TD} font-mono text-[0.72rem] text-ink-2`}>{v.usedBy[0]?.destination ?? '—'}</td>
              <td className={`${TD} max-lg:sticky max-lg:right-0 max-lg:bg-panel`}>
                <DeleteButton label={t('Remove volume {name}', { name: v.name })} disabled={v.usedBy.length > 0} onClick={() => onRemove(v)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
