// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostFileEntry } from '@servix/types';
import { FileText, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { useAddHost } from '../api/actions/use-add-host';
import { useDeleteHost } from '../api/actions/use-delete-host';
import { useUpdateHost } from '../api/actions/use-update-host';
import type { Report } from '../report';
import { HostEntryDialog } from './host-entry-dialog';
import { t } from '@/lib/i18n';

type Dialog = { kind: 'add' } | { kind: 'edit'; entry: HostFileEntry } | { kind: 'delete'; entry: HostFileEntry } | null;

/** The server's real /etc/hosts: search, add, edit and remove mappings. */
export function HostFileEntries({ hosts, canManage, report }: { hosts: HostFileEntry[]; canManage: boolean; report: Report }) {
  const [q, setQ] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const add = useAddHost();
  const update = useUpdateHost();
  const del = useDeleteHost();
  const needle = q.trim().toLowerCase();
  const shown = needle ? hosts.filter((h) => [h.ip, h.hostname, ...h.aliases, h.comment].some((x) => x.toLowerCase().includes(needle))) : hosts;

  return (
    <Panel title={t('Host File Entries')} subtitle={t('Manage custom hostname to IP mappings (/etc/hosts).')} icon={FileText} className="min-h-0 flex-1">
      <div className="flex min-h-0 flex-1 flex-col px-[0.8rem] pb-[0.8rem]">
        <div className="mb-[0.8rem] flex gap-[0.8rem]">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-[0.6rem] h-[0.9rem] w-[0.9rem] -translate-y-1/2 text-ink-2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('Search host entries...')}
              className="h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field pr-[0.75rem] pl-[2rem] text-[0.85rem] text-ink outline-none placeholder:text-muted focus:border-brand"
            />
          </div>
          <Btn variant="primary" icon={<Plus className="h-[0.85rem] w-[0.85rem]" />} disabled={!canManage} onClick={() => setDialog({ kind: 'add' })}>
            {t('Add Entry')}
          </Btn>
        </div>

        <div className="min-h-[8rem] flex-1 overflow-y-auto rounded-[0.4rem] border border-line">
          <table className="w-full text-left text-[0.8rem]">
            <thead className="sticky top-0 bg-[#0a1e3d] text-ink-2">
              <tr className="h-[2rem]">
                <th className="pl-[0.8rem] font-normal">#</th>
                <th className="font-normal">{t('IP Address')}</th>
                <th className="font-normal">{t('Hostname')}</th>
                <th className="font-normal">{t('Alias / Comment')}</th>
                <th className="pr-[0.8rem] text-right font-normal">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.length ? (
                shown.map((h, i) => (
                  <tr key={`${h.ip} ${h.hostname} ${i}`} className="h-[2.2rem] border-t border-line text-ink hover:bg-white/5">
                    <td className="pl-[0.8rem]">{i + 1}</td>
                    <td className="font-mono text-[0.76rem]">{h.ip}</td>
                    <td className="text-white">{h.hostname}</td>
                    <td className="max-w-[14rem] truncate" title={[h.aliases.join(' '), h.comment].filter(Boolean).join(' — ')}>
                      {[h.aliases.join(', '), h.comment].filter(Boolean).join(' — ') || '—'}
                    </td>
                    <td className="pr-[0.8rem] text-right">
                      <div className="flex items-center justify-end gap-[0.4rem]">
                        <button type="button" aria-label={t('Edit {hostname}', { hostname: h.hostname })} disabled={!canManage} onClick={() => setDialog({ kind: 'edit', entry: h })} className="flex h-[1.5rem] w-[1.5rem] items-center justify-center rounded-[0.3rem] border border-line transition-colors hover:border-brand/60 hover:text-white disabled:opacity-40">
                          <Pencil className="h-[0.75rem] w-[0.75rem]" />
                        </button>
                        <button type="button" aria-label={t('Delete {hostname}', { hostname: h.hostname })} disabled={!canManage} onClick={() => setDialog({ kind: 'delete', entry: h })} className="flex h-[1.5rem] w-[1.5rem] items-center justify-center rounded-[0.3rem] border border-red/60 bg-[#5a1422] text-[#ff8a9a] transition-colors hover:bg-[#7a1a2e] disabled:opacity-40">
                          <Trash2 className="h-[0.75rem] w-[0.75rem]" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-[1rem] text-center text-muted">
                    {needle ? t('No entry matches your search.') : t('No host entries found.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dialog?.kind === 'add' && <HostEntryDialog onClose={() => setDialog(null)} onSave={(e) => add.mutateAsync(e).then(() => report(Promise.resolve(), t('Added {hostname} → {ip}.', { hostname: e.hostname, ip: e.ip })))} />}
      {dialog?.kind === 'edit' && (
        <HostEntryDialog
          entry={dialog.entry}
          onClose={() => setDialog(null)}
          onSave={(e) => update.mutateAsync({ ...e, oldIp: dialog.entry.ip, oldHostname: dialog.entry.hostname }).then(() => report(Promise.resolve(), t('Saved {hostname} → {ip}.', { hostname: e.hostname, ip: e.ip })))}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={t('Delete host entry')}
          body={
            <>
              {t('Remove')} <b className="text-white">{dialog.entry.hostname}</b> → {dialog.entry.ip} {t('from /etc/hosts?')}
              {/^(localhost|ip6-localhost)$/.test(dialog.entry.hostname) && t(' Programs on this server rely on this entry.')}
            </>
          }
          confirm={t('Delete Entry')}
          onClose={() => setDialog(null)}
          onConfirm={() => del.mutateAsync({ ip: dialog.entry.ip, hostname: dialog.entry.hostname }).then(() => report(Promise.resolve(), t('Removed {hostname}.', { hostname: dialog.entry.hostname })))}
        />
      )}
    </Panel>
  );
}
