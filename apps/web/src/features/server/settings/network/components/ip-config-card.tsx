// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { InterfaceConfig, StaticRoute } from '@servix/types';
import { isIPv4, isIPv6 } from '@servix/validation';
import { Plus, Trash2, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { maskToPrefix, prefixToMask } from '../net-format';
import { FieldRow } from './form/field-row';
import { RadioOption } from './form/radio-option';
import { t as tr } from '@/lib/i18n';

export type IpSettings = Pick<InterfaceConfig, 'ipv4' | 'ipv6' | 'dns' | 'mtu' | 'routes'>;
type Tab = 'ipv4' | 'ipv6' | 'dns' | 'routing';

const input = 'h-[1.95rem] w-full rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.55rem] text-[0.76rem] text-white placeholder:text-subtle disabled:opacity-50';

/** Which field is wrong, else null. Pure. */
function problem(s: IpSettings, v4: { ip: string; mask: string; gw: string }, v6: string): string | null {
  if (s.ipv4.method === 'unknown') return 'Choose DHCP or a static address for IPv4';
  if (s.ipv6.method === 'unknown') return 'Choose how IPv6 is configured';
  if (s.ipv4.method === 'static') {
    if (!isIPv4(v4.ip)) return 'Enter a valid IPv4 address';
    if (maskToPrefix(v4.mask) == null) return 'Enter a valid subnet mask (e.g. 255.255.255.0 or 24)';
    if (v4.gw && !isIPv4(v4.gw)) return 'Enter a valid gateway address';
  }
  if (s.ipv6.method === 'static' && !/^[0-9a-fA-F:]+\/\d{1,3}$/.test(v6)) return 'Enter an IPv6 address with a prefix, e.g. 2001:db8::10/64';
  if (s.dns.some((d) => !isIPv4(d) && !isIPv6(d))) return 'DNS servers must be IP addresses';
  return null;
}

/**
 * IP Configuration of the selected interface: IPv4 (DHCP or static), IPv6,
 * per-interface DNS and static routes, applied together. Mount with a key
 * per loaded configuration so the form starts from what is saved.
 */
export function IpConfigCard({ cfg, canManage, busy, onApply }: { cfg: InterfaceConfig | undefined; canManage: boolean; busy: boolean; onApply: (s: IpSettings) => void }) {
  const [tab, setTab] = useState<Tab>('ipv4');
  const first = cfg?.ipv4.addresses[0]?.split('/');
  const [s, setS] = useState<IpSettings | null>(cfg ? { ipv4: cfg.ipv4, ipv6: cfg.ipv6, dns: cfg.dns, mtu: cfg.mtu, routes: cfg.routes } : null);
  const [v4, setV4] = useState({ ip: first?.[0] ?? '', mask: first?.[1] ? prefixToMask(Number(first[1])) : '', gw: cfg?.ipv4.gateway ?? '' });
  const [v6, setV6] = useState(cfg?.ipv6.addresses[0] ?? '');
  const [dnsText, setDnsText] = useState(cfg?.dns.join(', ') ?? '');
  const [route, setRoute] = useState<{ to: string; via: string; metric: string }>({ to: '', via: '', metric: '' });
  const locked = !canManage || !cfg || !!cfg.readOnly;

  const settings = (): IpSettings | null => {
    if (!s) return null;
    const prefix = maskToPrefix(v4.mask);
    const extra = (cfg?.ipv4.addresses ?? []).slice(1);
    return {
      ...s,
      ipv4: s.ipv4.method === 'static' ? { method: 'static', addresses: [`${v4.ip}/${prefix}`, ...extra], gateway: v4.gw || null } : { method: s.ipv4.method, addresses: [], gateway: null },
      ipv6: s.ipv6.method === 'static' ? { method: 'static', addresses: [v6, ...(cfg?.ipv6.addresses ?? []).slice(1)] } : { method: s.ipv6.method, addresses: [] },
      dns: dnsText.split(/[\s,]+/).filter(Boolean),
    };
  };
  const next = settings();
  const err = next ? problem(next, v4, v6) : null;
  const tabs: [Tab, string][] = [
    ['ipv4', 'IPv4'],
    ['ipv6', 'IPv6'],
    ['dns', 'DNS'],
    ['routing', 'Routing'],
  ];
  const set4 = (method: 'dhcp' | 'static') => s && setS({ ...s, ipv4: { ...s.ipv4, method } });
  const set6 = (method: IpSettings['ipv6']['method']) => s && setS({ ...s, ipv6: { ...s.ipv6, method } });
  const addRoute = () => {
    if (!s || !/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(route.to) || !isIPv4(route.via)) return;
    const r: StaticRoute = { to: route.to, via: route.via, metric: route.metric ? Number(route.metric) : null };
    setS({ ...s, routes: [...s.routes.filter((x) => x.to !== r.to), r] });
    setRoute({ to: '', via: '', metric: '' });
  };

  return (
    <Panel
      title={tr('IP Configuration')}
      tight
      actions={cfg && <span className="truncate text-[0.72rem] text-ink-2">{cfg.name}{cfg.backend ? ` · ${cfg.backend}` : ''}</span>}
    >
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[16.1rem_minmax(0,1fr)] gap-x-[1.1rem] px-[0.7rem] pt-[0.55rem] pb-[0.6rem]">
        <div className="flex min-h-0 flex-col">
          <div role="tablist" className="grid h-[1.95rem] shrink-0 grid-cols-4 overflow-hidden rounded-[0.3rem] border border-line">
            {tabs.map(([t, label]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`border-r border-line text-[0.74rem] last:border-r-0 ${tab === t ? 'bg-brand-deep text-white' : 'text-ink hover:text-white'}`}>
                {label}
              </button>
            ))}
          </div>
          {cfg?.readOnly ? (
            <p className="mt-[0.8rem] text-[0.74rem] text-amber">{cfg.readOnly}</p>
          ) : tab === 'ipv4' ? (
            <div className="mt-[0.8rem] flex flex-col gap-[0.75rem]">
              <p className="text-[0.8rem] text-white">{tr('Connection Method')}</p>
              <RadioOption name="m4" checked={s?.ipv4.method === 'dhcp'} disabled={locked} onChange={() => set4('dhcp')} title={tr('Automatic (DHCP)')} hint={tr('Automatically obtain IP address')} />
              <RadioOption name="m4" checked={s?.ipv4.method === 'static'} disabled={locked} onChange={() => set4('static')} title={tr('Manual (Static IP)')} hint={tr('Use static IP address configuration')} />
            </div>
          ) : tab === 'ipv6' ? (
            <div className="mt-[0.7rem] grid grid-cols-2 gap-[0.6rem]">
              <RadioOption name="m6" checked={s?.ipv6.method === 'auto'} disabled={locked} onChange={() => set6('auto')} title={tr('Automatic')} hint={tr('Router advertisements')} />
              <RadioOption name="m6" checked={s?.ipv6.method === 'dhcp'} disabled={locked} onChange={() => set6('dhcp')} title={tr('DHCPv6')} />
              <RadioOption name="m6" checked={s?.ipv6.method === 'static'} disabled={locked} onChange={() => set6('static')} title={tr('Static')} />
              <RadioOption name="m6" checked={s?.ipv6.method === 'disabled'} disabled={locked} onChange={() => set6('disabled')} title={tr('Disabled')} hint={tr('IPv6 off here')} />
            </div>
          ) : tab === 'dns' ? (
            <p className="mt-[0.8rem] text-[0.74rem] leading-[1.1rem] text-ink">{tr('DNS servers for this interface only. Leave empty to use the ones DHCP provides; system-wide servers are set in DNS Settings below.')}</p>
          ) : (
            <div className="mt-[0.6rem] min-h-0 flex-1 overflow-y-auto">
              {(s?.routes ?? []).map((r) => (
                <div key={r.to} className="flex h-[1.8rem] items-center gap-[0.5rem] border-b border-line text-[0.74rem] text-ink">
                  <span className="min-w-0 flex-1 truncate">
                    {r.to} → {r.via}
                    {r.metric != null ? ` (${r.metric})` : ''}
                  </span>
                  <button type="button" aria-label={tr('Remove route {to}', { to: r.to })} disabled={locked} onClick={() => s && setS({ ...s, routes: s.routes.filter((x) => x !== r) })} className="text-red disabled:opacity-40">
                    <Trash2 className="h-[0.85rem] w-[0.85rem]" />
                  </button>
                </div>
              ))}
              {!s?.routes.length && <p className="mt-[0.5rem] text-[0.74rem] text-muted">{tr('No static routes saved for this interface.')}</p>}
            </div>
          )}
        </div>
        <div className="flex min-h-0 flex-col gap-[0.55rem] border-l border-line pl-[1.1rem]">
          {tab === 'ipv4' && (
            <>
              <FieldRow label={tr('IP Address')}>
                <input className={input} value={v4.ip} placeholder={s?.ipv4.method === 'dhcp' ? tr('Assigned by DHCP') : '192.168.1.10'} disabled={locked || s?.ipv4.method !== 'static'} onChange={(e) => setV4({ ...v4, ip: e.target.value.trim() })} />
              </FieldRow>
              <FieldRow label={tr('Subnet Mask')}>
                <input className={input} value={v4.mask} placeholder="255.255.255.0" disabled={locked || s?.ipv4.method !== 'static'} onChange={(e) => setV4({ ...v4, mask: e.target.value.trim() })} />
              </FieldRow>
              <FieldRow label={tr('Gateway')}>
                <input className={input} value={v4.gw} placeholder={tr('Optional')} disabled={locked || s?.ipv4.method !== 'static'} onChange={(e) => setV4({ ...v4, gw: e.target.value.trim() })} />
              </FieldRow>
            </>
          )}
          {tab === 'ipv6' && (
            <FieldRow label={tr('Address / prefix')}>
              <input className={input} value={v6} placeholder={tr('2001:db8::10/64')} disabled={locked || s?.ipv6.method !== 'static'} onChange={(e) => setV6(e.target.value.trim())} />
            </FieldRow>
          )}
          {tab === 'dns' && (
            <FieldRow label={tr('DNS servers')}>
              <input className={input} value={dnsText} placeholder={tr('From DHCP')} disabled={locked} onChange={(e) => setDnsText(e.target.value)} />
            </FieldRow>
          )}
          {tab === 'routing' && (
            <>
              <FieldRow label={tr('Destination')}>
                <input className={input} value={route.to} placeholder="10.0.0.0/8" disabled={locked} onChange={(e) => setRoute({ ...route, to: e.target.value.trim() })} />
              </FieldRow>
              <FieldRow label={tr('Gateway')}>
                <input className={input} value={route.via} placeholder="192.168.1.254" disabled={locked} onChange={(e) => setRoute({ ...route, via: e.target.value.trim() })} />
              </FieldRow>
              <div className="flex gap-[0.6rem]">
                <input className={`${input} w-[7.8rem]`} value={route.metric} placeholder={tr('Metric')} disabled={locked} onChange={(e) => setRoute({ ...route, metric: e.target.value.replace(/\D/g, '') })} />
                <Btn disabled={locked} onClick={addRoute} icon={<Plus className="h-[0.85rem] w-[0.85rem]" />}>
                  {tr('Add route')}
                </Btn>
              </div>
            </>
          )}
          <div className="mt-auto flex items-center justify-end gap-[0.6rem]">
            {err && !locked && <span className="min-w-0 truncate text-[0.7rem] text-red">{err}</span>}
            <Btn size="md" variant="primary" disabled={locked || busy || !next || !!err} onClick={() => next && onApply(next)} className="w-[8.4rem]" icon={<Wand2 className="h-[0.9rem] w-[0.9rem]" />}>
              {busy ? tr('Applying…') : tr('Apply Changes')}
            </Btn>
          </div>
        </div>
      </div>
    </Panel>
  );
}
