// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Server, Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { useState } from 'react';
import { Panel } from '../../components/panel';
import { Btn } from '../../components/btn';
import { StatusDot } from '../../components/status-dot';
import { useFeedback } from '../../use-feedback';
import type { NtpServerStat } from '@servix/types';
import { useSetNtpServers } from '../api/actions/use-set-ntp-servers';
import { t } from '@/lib/i18n';

/** Manage and monitor the NTP servers the host daemon really uses. */
export function NtpServers({ servers }: { servers: NtpServerStat[] }) {
  const fb = useFeedback();
  const setServers = useSetNtpServers();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const save = (list: string[]) => {
    setServers.mutate(
      { servers: list.map((address) => ({ address, enabled: true })) },
      {
        onSuccess: () => fb.setNotice(t('NTP server list saved')),
        onError: (e: Error) => fb.setError(e.message || t('Could not save the server list')),
      },
    );
  };

  const addresses = servers.map((s) => s.address);
  const validate = (s: string) => /^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/.test(s) || /^[0-9a-fA-F:]+$/.test(s);

  return (
    <Panel
      icon={Server}
      title={t('NTP Servers')}
      subtitle={t('Manage and monitor configured NTP servers.')}
      actions={
        <Btn variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => setAdding(true)}>
          {t('Add Server')}
        </Btn>
      }
    >
      <div className="flex flex-col p-[0.8rem]">
        <div className="rounded-[0.4rem] border border-line bg-field overflow-hidden">
          <table className="w-full text-left text-[0.75rem]">
            <thead className="border-b border-line-soft bg-panel">
              <tr>
                <th className="px-3 py-2 font-medium text-ink w-8">#</th>
                <th className="px-3 py-2 font-medium text-ink">{t('Server Address')}</th>
                <th className="px-3 py-2 font-medium text-ink">{t('Status')}</th>
                <th className="px-3 py-2 font-medium text-ink">{t('Stratum')}</th>
                <th className="px-3 py-2 font-medium text-ink">{t('Last Response')}</th>
                <th className="px-3 py-2 font-medium text-ink">{t('Offset')}</th>
                <th className="px-3 py-2 font-medium text-ink w-16 text-right">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {servers.length === 0 && !adding && (
                <tr>
                  <td colSpan={7} className="px-3 py-4 text-center text-ink-2">{t('No NTP servers configured')}</td>
                </tr>
              )}
              {servers.map((server, i) => (
                <tr key={`${server.id}-${server.address}`} className="hover:bg-white/5">
                  <td className="px-3 py-2 text-ink-2">{i + 1}</td>
                  <td className="px-3 py-2 text-ink">
                    {editing === server.address ? (
                      <input
                        autoFocus
                        className="w-full rounded border border-line-strong bg-canvas-1 px-2 py-1 font-mono text-[0.75rem] text-white"
                        defaultValue={server.address}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const v = e.currentTarget.value.trim();
                            if (!validate(v)) return fb.setError(t('Enter a host name or IP address'));
                            if (v !== server.address) save(addresses.map((a) => (a === server.address ? v : a)));
                            setEditing(null);
                          }
                          if (e.key === 'Escape') setEditing(null);
                        }}
                        onBlur={() => setEditing(null)}
                      />
                    ) : (
                      server.address
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <StatusDot tone={server.status === 'Online' ? 'green' : 'amber'}>{server.status}</StatusDot>
                  </td>
                  <td className="px-3 py-2 text-ink-2">{server.stratum || '—'}</td>
                  <td className="px-3 py-2 text-ink-2">{server.lastResponse}</td>
                  <td className="px-3 py-2 text-ink-2">{server.offset}</td>
                  <td className="px-3 py-2 text-right">
                    {removing === server.address ? (
                      <div className="flex items-center justify-end gap-1">
                        <button
                          aria-label={t('Confirm remove')}
                          className="flex h-6 w-6 items-center justify-center rounded border border-red/40 bg-red/10 text-red"
                          onClick={() => {
                            save(addresses.filter((a) => a !== server.address));
                            setRemoving(null);
                          }}
                        >
                          <Check className="h-[0.85rem] w-[0.85rem]" />
                        </button>
                        <button aria-label={t('Cancel remove')} className="flex h-6 w-6 items-center justify-center rounded border border-line-strong text-ink" onClick={() => setRemoving(null)}>
                          <X className="h-[0.85rem] w-[0.85rem]" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-1">
                        <button aria-label={t('Edit {address}', { address: server.address })} className="flex h-6 w-6 items-center justify-center rounded border border-line-strong text-ink hover:bg-white/10 hover:text-white" onClick={() => setEditing(server.address)}>
                          <Pencil className="h-[0.85rem] w-[0.85rem]" />
                        </button>
                        <button aria-label={t('Remove {address}', { address: server.address })} className="flex h-6 w-6 items-center justify-center rounded border border-red/30 text-red hover:bg-red/10" onClick={() => setRemoving(server.address)}>
                          <Trash2 className="h-[0.85rem] w-[0.85rem]" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {adding && (
                <tr className="bg-panel/50">
                  <td className="px-3 py-2 text-ink-2">{servers.length + 1}</td>
                  <td className="px-3 py-2" colSpan={6}>
                    <input
                      autoFocus
                      placeholder={t('e.g. pool.ntp.org or 192.168.1.1')}
                      className="w-full max-w-[24rem] rounded border border-line-strong bg-canvas-1 px-2 py-1 font-mono text-[0.75rem] text-white"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const v = e.currentTarget.value.trim();
                          if (validate(v)) {
                            save([...addresses, v]);
                            setAdding(false);
                            setDraft('');
                          } else fb.setError(t('Enter a host name or IP address'));
                        }
                        if (e.key === 'Escape') setAdding(false);
                      }}
                      onBlur={() => {
                        if (!draft) setAdding(false);
                      }}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Panel>
  );
}
