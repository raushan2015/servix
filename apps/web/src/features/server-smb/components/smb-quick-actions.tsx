// Author: RAUSHAN KUMAR CHAUDHARY
import { Download, FolderOpen, FolderPlus, Upload, UserPlus, UsersRound } from 'lucide-react';
import { t, tk } from '@/lib/i18n';

export type SmbQuick = 'share' | 'user' | 'group' | 'import' | 'export' | 'files';

const TILES: [SmbQuick, string, typeof FolderPlus][] = [
  ['share', tk('Create Share'), FolderPlus],
  ['user', tk('Add User'), UserPlus],
  ['group', tk('Add Group'), UsersRound],
  ['import', tk('Import from Config'), Upload],
  ['export', tk('Export Config'), Download],
  ['files', tk('Open File Manager'), FolderOpen],
];

/** Shortcuts under Storage Usage. */
export function SmbQuickActions({ onAction }: { onAction: (a: SmbQuick) => void }) {
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.85rem] pt-[0.7rem] pb-[0.7rem]">
      <h2 className="text-[0.98rem] font-semibold text-white">{t('Quick Actions')}</h2>
      <div className="mt-[0.5rem] grid flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[0.45rem]">
        {TILES.map(([a, label, Icon], i) => (
          <button key={a} type="button" onClick={() => onAction(a)} className={`flex items-center justify-center gap-[0.4rem] rounded-[0.4rem] border border-line-strong bg-[#0b1d36] px-[0.3rem] text-[0.7rem] leading-[0.85rem] text-ink hover:border-brand/60 ${i < 3 ? 'flex-col' : ''}`}>
            <Icon className="h-[1rem] w-[1rem] shrink-0" /> {t(label)}
          </button>
        ))}
      </div>
    </section>
  );
}
