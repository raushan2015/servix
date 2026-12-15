// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbShare } from '@servix/types';
import { bytes, folderColor } from '../smb-format';
import { FolderIcon } from './folder-icon';
import { t } from '@/lib/i18n';

/** Grid view of shares: big folder tiles. */
export function SharesGrid({ shares, selected, onSelect }: { shares: SmbShare[]; selected: string | null; onSelect: (name: string) => void }) {
  return (
    <div className="scrollbar-thin grid min-h-0 flex-1 auto-rows-[7.2rem] grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[0.6rem] overflow-y-auto px-[0.9rem] pb-[0.8rem]">
      {shares.map((s) => (
        <button key={s.name} type="button" onClick={() => onSelect(s.name)} className={`flex flex-col items-start rounded-[0.5rem] border p-[0.7rem] text-left ${s.name === selected ? 'border-brand bg-[#0b2447]' : 'border-line hover:border-brand/60'}`}>
          <FolderIcon color={folderColor(s.name)} size="2rem" />
          <span className="mt-[0.4rem] w-full truncate font-medium text-white">{s.name}</span>
          <span className="w-full truncate text-[0.72rem] text-ink-2">{s.path}</span>
          <span className="mt-auto flex w-full justify-between text-[0.72rem]">
            <span className={s.enabled ? 'text-green' : 'text-red'}>{s.enabled ? t('Active') : t('Disabled')}</span>
            <span className="text-ink">{s.sizeBytes == null ? '' : bytes(s.sizeBytes, 1)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
