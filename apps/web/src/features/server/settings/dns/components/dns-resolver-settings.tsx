// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DnsOverview, DnsResolverSettings } from '@servix/types';
import { Check, Plus, Settings, X } from 'lucide-react';
import { useState } from 'react';
import { SelectInput, TextInput } from '@/components/form/fields';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { useSaveResolver } from '../api/actions/use-save-resolver';
import { useSetDns } from '../api/actions/use-set-dns';
import type { Report } from '../report';
import { t } from '@/lib/i18n';

type Draft = Omit<DnsResolverSettings, 'supported'>;
const DOMAIN = /^(?=.{1,253}$)([A-Za-z0-9_]([A-Za-z0-9_-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

const Row = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[14rem_auto_1fr] items-center gap-[1rem] text-[0.84rem] max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:gap-x-[0.8rem] max-lg:gap-y-[0.2rem]">
    <span className="text-ink">{label}</span>
    {children}
    <span className="text-[0.74rem] text-ink-2 max-lg:col-span-2">{hint}</span>
  </div>
);

/** Search domains (any resolver) and the systemd-resolved options, read from and saved to the host. */
export function DnsResolverSettingsCard({ overview, canManage, report }: { overview: DnsOverview | undefined; canManage: boolean; report: Report }) {
  const saveResolver = useSaveResolver();
  const setDns = useSetDns();
  const real = overview?.resolverSettings;
  const supported = real?.supported ?? false;
  const [draft, setDraft] = useState<Partial<Draft>>({});
  const [domains, setDomains] = useState<string[] | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  const v: Draft = { dnsOverTls: 'no', dnssec: 'no', llmnr: 'yes', mdns: 'yes', cache: 'yes', resolveSingleLabel: false, ...real, ...draft };
  const list = domains ?? overview?.searchDomains ?? [];
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const optionsDirty = !!real && (Object.keys(draft) as (keyof Draft)[]).some((k) => draft[k] !== real[k]);
  const domainsDirty = domains != null && JSON.stringify(domains) !== JSON.stringify(overview?.searchDomains ?? []);
  const busy = saveResolver.isPending || setDns.isPending;
  const off = !canManage || !supported;

  const addDomain = () => {
    const d = (adding ?? '').trim().replace(/\.$/, '');
    if (!d) return setAdding(null);
    if (!DOMAIN.test(d) || list.includes(d)) return;
    setDomains([...list, d]);
    setAdding(null);
  };

  const apply = async () => {
    if (domainsDirty) {
      // Keep the servers that were set here; servers learnt from DHCP stay per-link.
      const servers = (overview?.servers ?? []).filter((s) => s.configured).map((s) => s.address);
      const ok = await report(setDns.mutateAsync({ servers, searchDomains: list }), t('Search domains saved.'));
      if (!ok) return;
      setDomains(null);
    }
    if (optionsDirty && supported) {
      const { dnsOverTls, dnssec, llmnr, mdns, cache, resolveSingleLabel } = v;
      const ok = await report(saveResolver.mutateAsync({ dnsOverTls, dnssec, llmnr, mdns, cache, resolveSingleLabel }), t('Resolver options saved; systemd-resolved restarted.'));
      if (ok) setDraft({});
    }
  };

  return (
    <Panel title={t('DNS Resolver Settings')} subtitle={t('Configure system resolver behavior and domain search settings.')} icon={Settings} className="min-h-0 shrink-0">
      <div className="flex flex-col gap-[0.8rem] px-[0.8rem] pb-[0.8rem]">
        <div className="grid grid-cols-1 lg:grid-cols-[14rem_1fr] items-start gap-[1rem] text-[0.84rem]">
          <span className="mt-[0.3rem] text-ink">{t('Domain Search List')}</span>
          <div className="flex flex-wrap gap-[0.4rem]">
            {list.map((domain) => (
              <span key={domain} className="inline-flex h-[1.8rem] items-center gap-[0.4rem] rounded-[0.3rem] border border-line-strong bg-white/5 px-[0.5rem] text-[0.74rem] text-white">
                {domain}
                {canManage && (
                  <button type="button" aria-label={t('Remove {domain}', { domain })} onClick={() => setDomains(list.filter((d) => d !== domain))} className="text-ink-2 hover:text-white">
                    <X className="h-[0.7rem] w-[0.7rem]" />
                  </button>
                )}
              </span>
            ))}
            {!list.length && adding == null && <span className="mt-[0.3rem] text-[0.74rem] text-ink-2">{t('No search domains.')}</span>}
            {adding != null ? (
              <TextInput
                autoFocus
                value={adding}
                onChange={(e) => setAdding(e.target.value)}
                onBlur={addDomain}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addDomain();
                  if (e.key === 'Escape') setAdding(null);
                }}
                invalid={!!adding.trim() && !DOMAIN.test(adding.trim().replace(/\.$/, ''))}
                placeholder={t('example.lan')}
                className="!h-[1.8rem] !w-[10rem] text-[0.74rem]"
              />
            ) : (
              canManage &&
              list.length < 6 && (
                <button type="button" onClick={() => setAdding('')} className="inline-flex h-[1.8rem] items-center gap-[0.3rem] rounded-[0.3rem] border border-line bg-field px-[0.5rem] text-[0.74rem] text-ink transition-colors hover:border-brand/60 hover:text-white">
                  <Plus className="h-[0.7rem] w-[0.7rem]" />
                  {t('Add')}
                </button>
              )
            )}
          </div>
        </div>

        {overview && !supported && (
          <p className="rounded-[0.4rem] border border-line bg-white/5 px-[0.7rem] py-[0.45rem] text-[0.74rem] text-ink-2">
            {t('The options below belong to systemd-resolved. DNS on this server is managed by {manager}, so they do not apply here.', { manager: overview.manager })}
          </p>
        )}

        <Row label={t('Resolve Single Label Names')} hint={t('Send single-label names (e.g. docker) to the DNS servers')}>
          <Toggle checked={v.resolveSingleLabel} disabled={off} onChange={(on) => set({ resolveSingleLabel: on })} label={t('Resolve single label names')} />
        </Row>
        <Row label={t('Cache DNS Queries')} hint={t('Keep answers in the systemd-resolved cache for faster lookups')}>
          <Toggle checked={v.cache !== 'no'} disabled={off} onChange={(on) => set({ cache: on ? 'yes' : 'no' })} label={t('Cache DNS queries')} />
        </Row>
        <div className="grid grid-cols-1 lg:grid-cols-[14rem_1fr] items-center gap-[1rem] text-[0.84rem]">
          <span className="text-ink">{t('DNSSEC')}</span>
          <SelectInput value={v.dnssec} disabled={off} onChange={(e) => set({ dnssec: e.target.value })}>
            <option value="no">{t('Off')}</option>
            <option value="allow-downgrade">{t('Validate when the server supports it')}</option>
            <option value="yes">{t('Always validate (unsigned-capable servers only)')}</option>
          </SelectInput>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[14rem_1fr] items-center gap-[1rem] text-[0.84rem]">
          <span className="text-ink">{t('DNS over TLS (DoT)')}</span>
          <SelectInput value={v.dnsOverTls} disabled={off} onChange={(e) => set({ dnsOverTls: e.target.value })}>
            <option value="no">{t('Off')}</option>
            <option value="opportunistic">{t('Opportunistic (fall back to plain DNS)')}</option>
            <option value="yes">{t('Always (servers must support TLS)')}</option>
          </SelectInput>
        </div>
        <Row label={t('LLMNR (Local Link Multicast)')} hint={v.llmnr === 'no' ? t('Disabled') : v.llmnr === 'resolve' ? t('Resolve only (does not answer)') : t('Enabled')}>
          <Toggle checked={v.llmnr !== 'no'} disabled={off} onChange={(on) => set({ llmnr: on ? 'yes' : 'no' })} label={t('LLMNR')} />
        </Row>
        <Row label={t('mDNS (Multicast DNS)')} hint={t('Enable .local hostname resolution (e.g. printer.local)')}>
          <Toggle checked={v.mdns !== 'no'} disabled={off} onChange={(on) => set({ mdns: on ? 'yes' : 'no' })} label={'mDNS'} />
        </Row>

        <div className="mt-[0.5rem] flex justify-end gap-[0.6rem]">
          {(optionsDirty || domainsDirty) && (
            <Btn
              onClick={() => {
                setDraft({});
                setDomains(null);
              }}
              disabled={busy}
            >
              {t('Discard')}
            </Btn>
          )}
          <Btn variant="primary" icon={<Check className="h-[0.85rem] w-[0.85rem]" />} disabled={!canManage || busy || !(optionsDirty || domainsDirty)} onClick={() => void apply()}>
            {busy ? t('Applying…') : t('Apply Settings')}
          </Btn>
        </div>
      </div>
    </Panel>
  );
}
