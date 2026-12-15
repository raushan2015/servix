// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { CornerLeftUp, Folder, HardDrive } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { TextInput } from '@/components/form/fields';
import { useFolder, useRoots } from '@/features/server-files/api/queries';
import { t } from '@/lib/i18n';

const row =
  'flex w-full flex-nowrap items-center gap-[0.6rem] px-[0.7rem] py-[0.45rem] text-left text-[0.82rem] text-ink hover:bg-white/5 hover:text-white';

/** Choose a folder on the Linux host: walk through the file manager's roots, or type any absolute path. */
export function FolderPickerDialog({
  initial,
  subtitle,
  onPick,
  onClose,
}: {
  initial?: string;
  subtitle?: string;
  onPick: (path: string) => void;
  onClose: () => void;
}) {
  const roots = useRoots().data ?? [];
  const [path, setPath] = useState(initial ?? '');
  const [typed, setTyped] = useState(initial ?? '');
  const folder = useFolder(path || null);
  const go = (p: string) => {
    const clean = p.trim().replace(/\/+$/, '');
    setPath(clean);
    setTyped(clean);
  };
  const atRoot = roots.some((r) => r.path === path);
  const folders = (folder.data ?? []).filter((e) => e.type === 'dir');
  return (
    <Dialog
      title={t('Choose a folder')}
      subtitle={subtitle ?? t('Pick a folder on this server, or type an absolute path.')}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button
            variant="solid"
            disabled={!typed.trim().startsWith('/') || typed.trim().length < 2}
            onClick={() => onPick(typed.trim().replace(/\/+$/, ''))}
            className="h-[2.3rem] px-[1.2rem]"
          >
            {t('Use this folder')}
          </Button>
        </>
      }
    >
      <TextInput
        data-autofocus
        aria-label={t('Folder')}
        value={typed}
        placeholder="/var/lib/servix"
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          go(typed);
        }}
      />
      <span className="mt-[0.3rem] mb-[0.6rem] block text-[0.72rem] text-muted">
        {t('Pick a folder below, or type a path and press Enter to browse it.')}
      </span>
      <ul className="h-[16rem] overflow-y-auto rounded-[0.4rem] border border-line scrollbar-thin">
        {!path &&
          roots.map((r) => (
            <li key={r.path}>
              <button type="button" onClick={() => go(r.path)} className={row}>
                <HardDrive className="h-[0.95rem] w-[0.95rem] shrink-0 text-brand-2" /> {r.path}
              </button>
            </li>
          ))}
        {path && (
          <li>
            <button
              type="button"
              onClick={() => go(atRoot ? '' : path.slice(0, path.lastIndexOf('/')))}
              className={row}
            >
              <CornerLeftUp className="h-[0.95rem] w-[0.95rem] shrink-0 text-ink-2" /> ..
            </button>
          </li>
        )}
        {path &&
          folders.map((f) => (
            <li key={f.path}>
              <button type="button" onClick={() => go(f.path)} className={row}>
                <Folder className="h-[0.95rem] w-[0.95rem] shrink-0 text-brand-2" />
                <span className="min-w-0 truncate">{f.name}</span>
              </button>
            </li>
          ))}
        {path && !folder.isLoading && !folders.length && (
          <li className="px-[0.7rem] py-[0.8rem] text-[0.78rem] text-ink-2">
            {folder.isError
              ? t('This folder cannot be shown here. You can still use the path typed above.')
              : t('No folders in here.')}
          </li>
        )}
      </ul>
    </Dialog>
  );
}
