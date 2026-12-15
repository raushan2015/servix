// Author: RAUSHAN KUMAR CHAUDHARY
import { FileText, SquareArrowOutUpRight } from 'lucide-react';
import { IconTile } from '../../components/icon-tile';
import { t } from '@/lib/i18n';

export interface SystemFileTile {
  path: string;
  label: string;
  hint: string;
}

/** Title block of the L-shaped "System Configuration Files" panel (under the settings list and first column). */
export function ConfigFilesHeader({ canManage }: { canManage: boolean }) {
  return (
    <header className="flex h-full items-center gap-[0.7rem] rounded-t-card border border-b-0 border-line bg-panel px-[0.8rem]">
      <IconTile icon={FileText} size="sm" />
      <div className="min-w-0">
        <h2 className="text-[0.86rem] font-semibold text-white">{t('System Configuration Files')}</h2>
        <p className="truncate text-[0.66rem] text-ink-2">{canManage ? t('Edit important system configuration files directly from the browser.') : t('Only the server owner can open system files.')}</p>
      </div>
    </header>
  );
}

/** Its full-width row of file shortcuts (a folder opens its file list). */
export function ConfigFilesTiles({ files, canManage, onOpen }: { files: SystemFileTile[]; canManage: boolean; onOpen: (f: SystemFileTile) => void }) {
  return (
    <div className="grid h-full grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-[0.45rem] rounded-b-card rounded-tr-card border border-t-0 border-line bg-panel px-[0.8rem] pb-[0.45rem]">
      {files.map((f) => (
        <button key={f.path} type="button" disabled={!canManage} onClick={() => onOpen(f)} className="flex items-center gap-[0.6rem] rounded-[0.4rem] border border-line-strong bg-[#0a1f3b] px-[0.6rem] text-left hover:border-brand/60 disabled:cursor-not-allowed disabled:opacity-50">
          <FileText className="h-[1.3rem] w-[1.3rem] shrink-0 text-ink" />
          <span className="min-w-0 flex-1 leading-[0.95rem]">
            <span className="block truncate text-[0.72rem] text-white">{f.label}</span>
            <span className="block truncate text-[0.64rem] text-ink-2">{f.hint}</span>
          </span>
          <SquareArrowOutUpRight className="h-[0.85rem] w-[0.85rem] shrink-0 text-ink" />
        </button>
      ))}
    </div>
  );
}
