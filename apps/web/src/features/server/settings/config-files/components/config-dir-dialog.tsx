// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { FileText, Folder } from 'lucide-react';
import { Dialog } from '@/components/form/dialog';
import { shortDate } from '../../settings-format';
import { useConfigDir } from '../api/queries';
import { t } from '@/lib/i18n';

/** Files in a folder under /etc; choosing one opens it (sub-folders open in place). */
export function ConfigDirDialog({ path, onPath, onFile, onClose }: { path: string; onPath: (p: string) => void; onFile: (p: string) => void; onClose: () => void }) {
  const dir = useConfigDir(path);
  const parent = path.split('/').slice(0, -1).join('/');
  return (
    <Dialog title={path} subtitle={t('Choose a file to edit.')} width="38rem" onClose={onClose}>
      <ul className="scrollbar-thin max-h-[24rem] divide-y divide-line-soft overflow-y-auto rounded-[0.4rem] border border-line-strong">
        {parent.startsWith('/etc') && (
          <li>
            <button type="button" onClick={() => onPath(parent)} className="flex w-full items-center gap-[0.6rem] px-[0.7rem] py-[0.4rem] text-left text-[0.8rem] text-ink hover:bg-white/5">
              <Folder className="h-[0.95rem] w-[0.95rem] text-amber" /> ..
            </button>
          </li>
        )}
        {dir.isLoading && <li className="p-[0.7rem] text-[0.8rem] text-ink-2">{t('Loading…')}</li>}
        {dir.error && <li className="p-[0.7rem] text-[0.8rem] text-red">{dir.error.message}</li>}
        {dir.data?.map((e) => (
          <li key={e.path}>
            <button type="button" onClick={() => (e.dir ? onPath(e.path) : onFile(e.path))} className="flex w-full items-center gap-[0.6rem] px-[0.7rem] py-[0.4rem] text-left text-[0.8rem] text-white hover:bg-white/5">
              {e.dir ? <Folder className="h-[0.95rem] w-[0.95rem] text-amber" /> : <FileText className="h-[0.95rem] w-[0.95rem] text-ink" />}
              <span className="flex-1 truncate">{e.name}</span>
              <span className="text-[0.72rem] text-ink-2">{e.dir ? '' : `${e.size} B · ${shortDate(e.modifiedAt)}`}</span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
