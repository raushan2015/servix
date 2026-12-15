// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CertificateInfo, HostTask } from '@servix/types';
import { Check, Copy, Eye, Search, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Panel } from '../../components/panel';
import { StatusDot } from '../../components/status-dot';
import { useFeedback } from '../../use-feedback';
import { useDeleteCertificate } from '../api/actions/use-delete-certificate';
import { useSetCertAutoRenew } from '../api/actions/use-set-cert-auto-renew';
import { t as tr } from '@/lib/i18n';

/** Search/filter/act on the certificates found on this host. */
export function CertificateList({ certificates, selected, onSelect, title = 'Certificate List', subtitle = 'Every certificate found on this host.', empty = 'No certificates found on this server — import or request one.' }: { certificates: CertificateInfo[]; selected: string | null; onSelect: (id: string) => void; title?: string; subtitle?: string; empty?: string }) {
  const fb = useFeedback();
  const remove = useDeleteCertificate();
  const auto = useSetCertAutoRenew();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('All Status');
  const [type, setType] = useState('All Types');
  const [service, setService] = useState('All Services');
  const [removing, setRemoving] = useState<string | null>(null);

  const types = [...new Set(certificates.map((c) => c.type))];
  const services = [...new Set(certificates.map((c) => c.service).filter(Boolean))];

  const rows = certificates.filter(
    (c) =>
      (!q || `${c.name} ${c.issuer} ${c.service} ${c.san.join(' ')}`.toLowerCase().includes(q.toLowerCase())) &&
      (status === 'All Status' || c.status === status) &&
      (type === 'All Types' || c.type === type) &&
      (service === 'All Services' || c.service === service),
  );

  return (
    <Panel title={title} subtitle={subtitle} tight>
      <div className="flex h-[2.5rem] shrink-0 items-center gap-[0.5rem] border-b border-line px-[0.8rem]">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute top-[0.5rem] left-[0.6rem] h-[0.9rem] w-[0.9rem] text-ink-2" />
          <input
            type="text"
            placeholder={tr('Search certificates (name, domain, issuer....)')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-[1.9rem] w-full rounded-[0.3rem] border border-line bg-panel-2 pl-[1.8rem] pr-[0.6rem] text-[0.74rem] text-white placeholder-ink-2 focus:border-brand-deep focus:outline-none"
          />
        </div>
        <select aria-label={tr('Filter by status')} value={status} onChange={(e) => setStatus(e.target.value)} className="h-[1.9rem] w-[9rem] rounded-[0.3rem] border border-line bg-panel-2 px-[0.4rem] text-[0.74rem] text-white focus:border-brand-deep focus:outline-none">
          {['All Status', 'Valid', 'Expiring', 'Expired'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select aria-label={tr('Filter by type')} value={type} onChange={(e) => setType(e.target.value)} className="h-[1.9rem] w-[9rem] rounded-[0.3rem] border border-line bg-panel-2 px-[0.4rem] text-[0.74rem] text-white focus:border-brand-deep focus:outline-none">
          {['All Types', ...types].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select aria-label={tr('Filter by service')} value={service} onChange={(e) => setService(e.target.value)} className="h-[1.9rem] w-[9rem] rounded-[0.3rem] border border-line bg-panel-2 px-[0.4rem] text-[0.74rem] text-white focus:border-brand-deep focus:outline-none">
          {['All Services', ...services].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-[0.74rem]">
          <thead className="sticky top-0 border-b border-line bg-panel text-[0.72rem] text-ink">
            <tr>
              <th className="w-[2.5rem] px-[0.6rem] py-[0.45rem] font-medium">#</th>
              <th className="py-[0.45rem] font-medium">{tr('Name / Domain')}</th>
              <th className="py-[0.45rem] font-medium">{tr('Issuer')}</th>
              <th className="py-[0.45rem] font-medium">{tr('Type')}</th>
              <th className="py-[0.45rem] font-medium">{tr('Valid From')}</th>
              <th className="py-[0.45rem] font-medium">{tr('Valid To')}</th>
              <th className="py-[0.45rem] font-medium">{tr('Status')}</th>
              <th className="py-[0.45rem] font-medium">{tr('Auto Renew')}</th>
              <th className="py-[0.45rem] font-medium">{tr('Service')}</th>
              <th className="py-[0.45rem] px-[0.6rem] text-right font-medium">{tr('Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {rows.length === 0 && (
              <tr>
                <td colSpan={10} className="py-[1.2rem] text-center text-ink-2">
                  {certificates.length === 0 ? empty : tr('No certificates match the filters.')}
                </td>
              </tr>
            )}
            {rows.map((c, i) => {
              const active = selected === c.id;
              return (
                <tr
                  key={c.id}
                  onClick={() => onSelect(c.id)}
                  className={`cursor-pointer transition-colors ${active ? 'bg-brand/10' : 'hover:bg-white/5'}`}
                >
                  <td className="px-[0.6rem] py-[0.4rem] text-ink-2">{i + 1}</td>
                  <td className="py-[0.4rem] text-white">{c.name}</td>
                  <td className="py-[0.4rem] text-ink">{c.issuer}</td>
                  <td className="py-[0.4rem] text-ink">{c.type}</td>
                  <td className="py-[0.4rem] text-ink-2">{c.validFrom}</td>
                  <td className={`py-[0.4rem] ${c.status === 'Expired' ? 'text-red' : 'text-ink-2'}`}>{c.validTo}</td>
                  <td className="py-[0.4rem]">
                    <StatusDot tone={c.status === 'Valid' ? 'green' : c.status === 'Expiring' ? 'amber' : 'red'}>
                      {c.status === 'Expiring' ? tr('Expiring ({daysRemaining} days)', { daysRemaining: c.daysRemaining }) : c.status}
                    </StatusDot>
                  </td>
                  <td className="py-[0.4rem]">
                    <button
                      type="button"
                      aria-pressed={c.autoRenew}
                      onClick={(e) => {
                        e.stopPropagation();
                        auto.mutate(
                          { id: c.id, enabled: !c.autoRenew },
                          {
                            onSuccess: () => fb.setNotice(c.autoRenew ? tr('Auto-renew off') : tr('Auto-renew on')),
                            onError: (err: Error) => fb.setError(err.message || tr('Could not change auto-renew')),
                          },
                        );
                      }}
                      className={`flex h-[1.1rem] w-[2rem] items-center rounded-full border px-[0.15rem] transition-colors ${c.autoRenew ? 'border-green/40 bg-green/20' : 'border-line bg-panel-2'}`}
                    >
                      <span className={`h-[0.8rem] w-[0.8rem] rounded-full transition-transform ${c.autoRenew ? 'translate-x-[0.8rem] bg-green' : 'bg-ink-2'}`} />
                    </button>
                  </td>
                  <td className="py-[0.4rem] text-ink-2">{c.service || tr('(Not in use)')}</td>
                  <td className="py-[0.4rem] px-[0.6rem] text-right">
                    {removing === c.id ? (
                      <div className="flex items-center justify-end gap-[0.3rem]">
                        <span className="text-[0.7rem] text-ink-2">{tr('Delete?')}</span>
                        <button
                          type="button"
                          aria-label={tr('Confirm delete')}
                          className="flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded-[0.3rem] border border-red/40 bg-red/20 text-red"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRemoving(null);
                            remove.mutate(
                              { id: c.id },
                              {
                                onSuccess: (r) => {
                                  if ((r as HostTask).id) fb.setNotice(tr('Delete started'));
                                  else fb.setNotice(tr('Certificate deleted'));
                                },
                                onError: (err: Error) => fb.setError(err.message || tr('Could not delete')),
                              },
                            );
                          }}
                        >
                          <Check className="h-[0.8rem] w-[0.8rem]" />
                        </button>
                        <button type="button" aria-label={tr('Cancel delete')} className="flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded-[0.3rem] border border-line bg-panel text-ink" onClick={(e) => { e.stopPropagation(); setRemoving(null); }}>
                          <X className="h-[0.8rem] w-[0.8rem]" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-[0.3rem]">
                        <button type="button" aria-label={tr('View {name}', { name: c.name })} className="flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded-[0.3rem] border border-line bg-panel text-ink hover:text-white" onClick={(e) => { e.stopPropagation(); onSelect(c.id); }}>
                          <Eye className="h-[0.8rem] w-[0.8rem]" />
                        </button>
                        <button
                          type="button"
                          aria-label={tr('Copy {name}', { name: c.name })}
                          className="flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded-[0.3rem] border border-line bg-panel text-ink hover:text-white"
                          onClick={(e) => {
                            e.stopPropagation();
                            void navigator.clipboard?.writeText(c.name);
                            fb.setNotice(tr('Certificate name copied'));
                          }}
                        >
                          <Copy className="h-[0.8rem] w-[0.8rem]" />
                        </button>
                        <button
                          type="button"
                          aria-label={tr('Delete {name}', { name: c.name })}
                          className="flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded-[0.3rem] border border-red/30 bg-red/10 text-red hover:bg-red/20"
                          disabled={c.source !== 'letsencrypt' && c.source !== 'import'}
                          title={c.source !== 'letsencrypt' && c.source !== 'import' ? tr('Only Let’s Encrypt and imported certificates can be deleted here') : tr('Delete certificate')}
                          onClick={(e) => {
                            e.stopPropagation();
                            setRemoving(c.id);
                          }}
                        >
                          <Trash2 className="h-[0.8rem] w-[0.8rem]" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
