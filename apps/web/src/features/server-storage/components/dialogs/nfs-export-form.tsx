// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { NfsExport, NfsExportClient, NfsSquash } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useSaveNfsExport } from '../../api/actions/use-save-nfs-export';
import { t } from '@/lib/i18n';

const FIELD = 'h-[1.9rem] min-w-0 rounded-[0.35rem] border border-line bg-panel-2 px-[0.55rem] text-[0.78rem] text-white placeholder:text-subtle';
const PATH = /^\/(mnt|srv|home|media|data|opt|storage|tank|pool)(\/[A-Za-z0-9._@+ -]+)*\/?$/;
const HOST = /^(\*|[A-Za-z0-9*?_.:-]{1,253}(\/\d{1,3})?)$/;

/** A folder, who may mount it and with which rights. `initial` changes a folder that is already shared. */
export function NfsExportForm({ initial, onSaved, onCancel }: { initial?: NfsExport; onSaved: (path: string) => void; onCancel: () => void }) {
  const save = useSaveNfsExport();
  const [path, setPath] = useState(initial?.path ?? '');
  const [clients, setClients] = useState<NfsExportClient[]>(initial?.clients ?? [{ host: '', readOnly: false }]);
  const [squash, setSquash] = useState<NfsSquash>(initial?.squash ?? 'root');
  const [create, setCreate] = useState(false);
  const [error, setError] = useState<string>();
  const hosts = clients.map((c) => c.host.trim());
  const ok = PATH.test(path) && hosts.every((h) => HOST.test(h)) && new Set(hosts).size === hosts.length;
  const set = (i: number, patch: Partial<NfsExportClient>) => setClients(clients.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  return (
    <form
      className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        save
          .mutateAsync({ path: path.replace(/\/+$/, ''), clients: clients.map((c) => ({ ...c, host: c.host.trim() })), squash, ...(create && { create }) })
          .then(() => onSaved(path))
          .catch((err: Error) => err.message !== 'Cancelled' && setError(err.message || t('The folder could not be shared')));
      }}
    >
      <input data-autofocus aria-label={t('Folder to share')} value={path} disabled={!!initial} onChange={(e) => setPath(e.target.value)} placeholder={t('Folder to share: /mnt/disks/data/media')} className={`${FIELD} w-full font-mono disabled:opacity-60`} />
      <div className="mt-[0.6rem] flex flex-col gap-[0.4rem]">
        {clients.map((c, i) => (
          <div key={i} className="flex items-center gap-[0.5rem]">
            <input aria-label={t('Machine or network {v1}', { v1: i + 1 })} value={c.host} onChange={(e) => set(i, { host: e.target.value })} placeholder={t('Who may mount it: 192.168.1.0/24, 192.168.1.20, nas.lan or * for everyone')} className={`${FIELD} flex-1 font-mono`} />
            <select aria-label={t('Access {v1}', { v1: i + 1 })} value={c.readOnly ? 'ro' : 'rw'} onChange={(e) => set(i, { readOnly: e.target.value === 'ro' })} className={`${FIELD} w-[9.5rem]`}>
              <option value="rw">{t('Read and write')}</option>
              <option value="ro">{t('Read-only')}</option>
            </select>
            <button type="button" aria-label={t('Remove machine or network {v1}', { v1: i + 1 })} disabled={clients.length === 1} onClick={() => setClients(clients.filter((_, j) => j !== i))} className="text-ink-2 hover:text-white disabled:opacity-30">
              <X className="h-[0.95rem] w-[0.95rem]" />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-[0.6rem] flex flex-wrap items-center gap-[0.6rem]">
        <Btn size="xs" disabled={clients.length >= 50} onClick={() => setClients([...clients, { host: '', readOnly: false }])} icon={<Plus className="h-[0.8rem] w-[0.8rem]" />}>
          {t('Another machine or network')}
        </Btn>
        <select aria-label={t('Whose files they become')} value={squash} onChange={(e) => setSquash(e.target.value as NfsSquash)} className={`${FIELD} w-[21rem] max-lg:max-w-full`}>
          <option value="root">{t("The other machine's root counts as nobody (usual)")}</option>
          <option value="all">{t('Everyone counts as nobody (public folder)')}</option>
          <option value="none">{t("Trust the other machine's root (backups, diskless)")}</option>
        </select>
        {!initial && (
          <label className="inline-flex cursor-pointer items-center gap-[0.4rem] text-[0.76rem] text-ink-2">
            <input type="checkbox" checked={create} onChange={(e) => setCreate(e.target.checked)} /> {t('Make the folder if it is not there')}
          </label>
        )}
      </div>
      <div className="mt-[0.6rem] flex items-center gap-[0.6rem]">
        <p className="min-w-0 flex-1 truncate text-[0.74rem] text-red" title={error}>
          {error ?? (hosts.includes('*') ? <span className="text-amber">{t('* lets every machine that reaches this server mount the folder.')}</span> : null)}
        </p>
        <Btn onClick={onCancel}>{t('Cancel')}</Btn>
        <Btn type="submit" variant="primary" disabled={!ok || save.isPending}>
          {save.isPending ? t('Saving…') : initial ? t('Save') : t('Share folder')}
        </Btn>
      </div>
    </form>
  );
}
