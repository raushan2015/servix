// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Check, Plus, Search, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { StatusDot } from '../../components/status-dot';
import { useFeedback } from '../../use-feedback';
import { useDeleteCertificateAuthority } from '../api/actions/use-delete-certificate-authority';
import { useCertificateAuthorities } from '../api/queries';
import { AddAuthorityDialog } from './add-authority-dialog';
import { DANGER_BTN, ICON_BTN } from './field-styles';
import { t } from '@/lib/i18n';

/** The authorities this server trusts: the distribution's, plus the ones added here. */
export function AuthoritiesTab() {
  const fb = useFeedback();
  const { data, isLoading, error } = useCertificateAuthorities(true);
  const remove = useDeleteCertificateAuthority();
  const [q, setQ] = useState('');
  const [show, setShow] = useState<'all' | 'added' | 'problem'>('all');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const all = data?.authorities ?? [];
  const rows = all.filter(
    (c) => (!q || `${c.name} ${c.organization}`.toLowerCase().includes(q.toLowerCase())) && (show === 'all' || (show === 'added' ? c.local : c.status !== 'Valid')),
  );
  const added = all.filter((c) => c.local).length;

  return (
    <Panel
      title={t('Certificate Authorities')}
      subtitle={data?.store ? t('{length} trusted authorities in {store} — {added} added on this server.', { length: all.length, store: data.store, added }) : t('The authorities this server trusts.')}
      tight
      actions={
        <Btn
          variant="primary"
          icon={<Plus className="h-[0.9rem] w-[0.9rem]" />}
          disabled={!data?.anchors}
          title={data && !data.anchors ? t('The trust store tool of this distribution was not found (update-ca-certificates or update-ca-trust)') : undefined}
          onClick={() => setAdding(true)}
        >
          {t('Add Authority')}
        </Btn>
      }
    >
      {adding && data?.anchors && <AddAuthorityDialog anchors={data.anchors} onClose={() => setAdding(false)} />}
      <div className="flex h-[2.5rem] shrink-0 items-center gap-[0.5rem] border-b border-line px-[0.8rem]">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute top-[0.5rem] left-[0.6rem] h-[0.9rem] w-[0.9rem] text-ink-2" />
          <input
            type="text"
            placeholder={t('Search authorities (name, organization…)')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-[1.9rem] w-full rounded-[0.3rem] border border-line bg-panel-2 pl-[1.8rem] pr-[0.6rem] text-[0.74rem] text-white placeholder-ink-2 focus:border-brand-deep focus:outline-none"
          />
        </div>
        <select aria-label={t('Show')} value={show} onChange={(e) => setShow(e.target.value as typeof show)} className="h-[1.9rem] w-[12rem] max-lg:max-w-full rounded-[0.3rem] border border-line bg-panel-2 px-[0.4rem] text-[0.74rem] text-white focus:border-brand-deep focus:outline-none">
          <option value="all">{t('All authorities')}</option>
          <option value="added">{t('Added on this server')}</option>
          <option value="problem">{t('Expiring or expired')}</option>
        </select>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-[0.74rem]">
          <thead className="sticky top-0 border-b border-line bg-panel text-[0.72rem] text-ink">
            <tr>
              <th className="w-[2.5rem] px-[0.6rem] py-[0.45rem] font-medium">#</th>
              <th className="py-[0.45rem] font-medium">{t('Name')}</th>
              <th className="py-[0.45rem] font-medium">{t('Organization')}</th>
              <th className="py-[0.45rem] font-medium">{t('Valid To')}</th>
              <th className="py-[0.45rem] font-medium">{t('Status')}</th>
              <th className="py-[0.45rem] font-medium">{t('Source')}</th>
              <th className="px-[0.6rem] py-[0.45rem] text-right font-medium">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="py-[1.2rem] text-center text-ink-2">
                  {isLoading ? t('Reading the trust store…') : error ? (error as Error).message : all.length === 0 ? t('No trust store was found on this server.') : t('No authorities match.')}
                </td>
              </tr>
            )}
            {rows.map((c, i) => (
              <tr key={c.id} className="hover:bg-white/5">
                <td className="px-[0.6rem] py-[0.4rem] text-ink-2">{i + 1}</td>
                <td className="py-[0.4rem] text-white">{c.name}</td>
                <td className="py-[0.4rem] text-ink">{c.organization || '—'}</td>
                <td className={`py-[0.4rem] ${c.status === 'Expired' ? 'text-red' : 'text-ink-2'}`}>{c.validTo}</td>
                <td className="py-[0.4rem]">
                  <StatusDot tone={c.status === 'Valid' ? 'green' : c.status === 'Expiring' ? 'amber' : 'red'}>{c.status === 'Expiring' ? t('Expiring ({daysRemaining} days)', { daysRemaining: c.daysRemaining }) : c.status}</StatusDot>
                </td>
                <td className="py-[0.4rem] text-ink-2">{c.local ? t('Added on this server') : t('System')}</td>
                <td className="px-[0.6rem] py-[0.4rem] text-right">
                  {removing === c.id ? (
                    <div className="flex items-center justify-end gap-[0.3rem]">
                      <span className="text-[0.7rem] text-ink-2">{t('Stop trusting?')}</span>
                      <button
                        type="button"
                        aria-label={t('Confirm remove')}
                        className={DANGER_BTN}
                        onClick={() => {
                          setRemoving(null);
                          remove.mutate({ id: c.id }, { onSuccess: () => fb.setNotice(t('{name} is no longer trusted', { name: c.name })), onError: (e: Error) => fb.setError(e.message || t('Could not remove the authority')) });
                        }}
                      >
                        <Check className="h-[0.8rem] w-[0.8rem]" />
                      </button>
                      <button type="button" aria-label={t('Cancel remove')} className={ICON_BTN} onClick={() => setRemoving(null)}>
                        <X className="h-[0.8rem] w-[0.8rem]" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex justify-end">
                      <button type="button" aria-label={t('Remove {name}', { name: c.name })} className={DANGER_BTN} disabled={!c.local} title={c.local ? t('Stop trusting this authority') : t('Ships with the operating system — managed by its ca-certificates package')} onClick={() => setRemoving(c.id)}>
                        <Trash2 className="h-[0.8rem] w-[0.8rem]" />
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
