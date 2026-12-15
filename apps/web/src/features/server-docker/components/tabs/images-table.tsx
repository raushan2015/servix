// Author: RAUSHAN KUMAR CHAUDHARY
import type { ImageItem } from '@servix/types';
import { ago, size } from '../../docker-format';
import { ImageIcon } from '../image-icon';
import { ImageRowMenu, type ImageAction } from '../image-row-menu';
import { TD, TH } from './row-actions';
import { t } from '@/lib/i18n';

export function ImagesTable({ items, now, onAction }: { items: ImageItem[]; now: number; onAction: (i: ImageItem, a: ImageAction) => void }) {
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-auto max-lg:max-h-[32rem]">
      <table className="w-full text-[0.78rem] max-lg:whitespace-nowrap">
        <thead>
          <tr>
            {['Repository', 'Tag', 'Image ID', 'Size', 'Created', 'Used by', ''].map((h) => (
              <th key={h} className={TH}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={`${i.id}-${i.repository}-${i.tag}`} className="hover:bg-white/[0.03]">
              <td className={TD}>
                <span className="flex flex-nowrap items-center gap-[0.5rem] text-white">
                  <ImageIcon image={i.repository} size="1.3rem" /> {i.repository}
                </span>
              </td>
              <td className={`${TD} text-ink`}>{i.tag}</td>
              <td className={`${TD} font-mono text-[0.72rem] text-ink-2`}>{i.id}</td>
              <td className={`${TD} text-ink`}>{size(i.size)}</td>
              <td className={`${TD} text-ink-2`}>{ago(i.createdAt, now)}</td>
              <td className={`${TD} text-ink-2`}>{i.containers ? t('{containers} container{v2}', { containers: i.containers, v2: i.containers > 1 ? 's' : '' }) : 'unused'}</td>
              <td className={`${TD} max-lg:sticky max-lg:right-0 max-lg:bg-panel`}>
                <ImageRowMenu i={i} onAction={(a) => onAction(i, a)} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
