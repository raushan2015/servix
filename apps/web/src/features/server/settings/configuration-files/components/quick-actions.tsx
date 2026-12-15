// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConfigFile } from '@servix/types';
import { Copy, Diff, Download, Edit, RotateCcw, RotateCw, Save, Terminal, Trash2, Upload, Zap, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import { t } from '@/lib/i18n';

export type QuickAction = 'save' | 'discard' | 'download' | 'backup' | 'diff' | 'template' | 'restore' | 'delete';

/** Everything you can do with the open file. Each entry acts on the real file on the server. */
export function QuickActions({ file, dirty, canManage, busy, onAction, onUpload }: { file: ConfigFile | null; dirty: boolean; canManage: boolean; busy: boolean; onAction: (a: QuickAction) => void; onUpload: (text: string) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  if (!file) return null;
  const item = 'flex w-full items-center gap-3 rounded p-2 text-left text-sm text-ink-1 transition-colors hover:bg-white/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent';
  const row = (action: QuickAction, Icon: LucideIcon, label: string, off: boolean, danger = false) => (
    <button type="button" disabled={off || busy} onClick={() => onAction(action)} className={danger ? `${item} !text-red-500 hover:!bg-red-500/10` : item}>
      <Icon className={`h-4 w-4 ${danger ? '' : 'text-ink-3'}`} /> {label}
    </button>
  );
  const sep = <div className="mx-2 my-1 h-px bg-line" />;

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-line bg-[#020a14]">
      <div className="flex items-center gap-2 border-b border-line bg-panel p-3 text-sm font-medium text-white">
        <Zap className="h-4 w-4 text-brand" />
        {t('Quick Actions')}
      </div>

      <div className="flex flex-col gap-1 overflow-y-auto p-2">
        <button type="button" disabled={!canManage || !dirty || busy} onClick={() => onAction('save')} className="group flex items-center justify-between rounded p-2 text-sm text-ink-1 transition-colors hover:bg-brand hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent">
          <div className="flex items-center gap-3">
            <Save className="h-4 w-4 text-brand group-hover:text-white" />
            <span>{t('Save Changes')}</span>
          </div>
          <span className="rounded border border-line bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-ink-3">{t('Ctrl + S')}</span>
        </button>
        {row('discard', RotateCcw, t('Discard Changes'), !dirty)}
        {sep}
        {row('download', Download, t('Download File'), false)}
        <button type="button" disabled={!canManage || busy} onClick={() => picker.current?.click()} className={item}>
          <Upload className="h-4 w-4 text-ink-3" /> {t('Upload New Version')}
        </button>
        <input
          ref={picker}
          type="file"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void f.text().then(onUpload);
          }}
        />
        {sep}
        {row('backup', Copy, t('Create Backup'), !canManage || !file.exists)}
        {row('diff', Diff, dirty ? t('View Diff (unsaved edits)') : t('View Diff (previous version)'), !dirty && !file.hasBackup)}
        {row('template', Edit, t('Start from a Template'), false)}
        {sep}
        <Link href="/server/settings/terminal" className={item}>
          <Terminal className="h-4 w-4 text-ink-3" /> {t('Open Terminal')}
        </Link>
        {sep}
        {row('restore', RotateCw, t('Restore Previous Version'), !canManage || !file.hasBackup, true)}
        {row('delete', Trash2, t('Delete File'), !canManage || !file.exists, true)}
      </div>
    </div>
  );
}
