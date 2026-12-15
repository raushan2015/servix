// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConfigFile } from '@servix/types';
import { FileText, ShieldAlert } from 'lucide-react';
import { bytes, dateTime } from '../../settings-format';
import { t } from '@/lib/i18n';

/** Size, times, owner and mode as the server's own `stat` reports them. */
export function FileInformation({ file, canManage, onEditPermissions }: { file: ConfigFile | null; canManage: boolean; onEditPermissions: () => void }) {
  if (!file) return null;
  const filename = file.path.split('/').pop() || '';
  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-line bg-[#020a14]">
      <div className="flex items-center gap-2 border-b border-line bg-panel p-3 text-sm font-medium text-white">
        <FileText className="h-4 w-4 text-brand" />
        {t('File Information')}
      </div>

      <div className="flex flex-col gap-4 p-4 text-sm">
        <div className="flex items-start gap-4">
          <div className="flex-shrink-0 rounded-lg border border-line bg-white/5 p-3">
            <FileText className="h-6 w-6 text-ink-2" />
          </div>
          <div className="flex min-w-0 flex-col">
            <div className="truncate font-medium text-white">{filename}</div>
            <div className="mt-1 truncate text-xs text-ink-3">{t('Path')}</div>
            <div className="truncate font-mono text-xs text-ink-1">{file.path}</div>
          </div>
        </div>

        <div className="grid grid-cols-[80px_1fr] gap-x-2 gap-y-3 text-xs">
          <div className="text-ink-3">{t('Size')}</div>
          <div className="truncate text-ink-1">{file.exists ? t('{v1} ({v2} bytes)', { v1: bytes(file.size), v2: file.size.toLocaleString('en-US') }) : t('New file (not saved yet)')}</div>
          <div className="text-ink-3">{t('Modified')}</div>
          <div className="truncate text-ink-1">{file.modifiedAt ? dateTime(file.modifiedAt) : '—'}</div>
          <div className="text-ink-3">{t('Owner')}</div>
          <div className="truncate text-ink-1">{file.owner ?? '—'}</div>
          <div className="text-ink-3">{t('Group')}</div>
          <div className="truncate text-ink-1">{file.group ?? '—'}</div>
          <div className="text-ink-3">{t('Permissions')}</div>
          <div className="font-mono text-ink-1">{file.modeText ? `${file.modeText} (${file.mode})` : '—'}</div>
          <div className="text-ink-3">{t('Earlier copy')}</div>
          <div className="text-ink-1">{file.hasBackup ? t('Kept (see History)') : t('None yet')}</div>
        </div>

        <button type="button" disabled={!canManage || !file.exists} onClick={onEditPermissions} className="mt-2 flex w-full items-center justify-center gap-2 rounded border border-line-strong bg-white/5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40">
          <ShieldAlert className="h-3.5 w-3.5" /> {t('Edit Permissions')}
        </button>
      </div>
    </div>
  );
}
