// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DnsSettings, InterfaceConfig, NetInterface, NetTrafficPoint } from '@servix/types';
import { EthernetPort, FileCog } from 'lucide-react';
import { Btn } from '../../components/btn';
import { StatusDot } from '../../components/status-dot';
import { linkStatus, prefixToMask, speed } from '../net-format';
import { InterfaceActions, type DetailAction } from './interface-actions';
import { AdvancedTab } from './detail/advanced-tab';
import { KindIcon } from './detail/kind-icon';
import { Rows } from './detail/kv-rows';
import { Table } from './detail/mini-table';
import { TrafficChart } from './traffic-chart';
import { t as tr, tk } from '@/lib/i18n';

export type DetailTab = 'overview' | 'configuration' | 'ipv4' | 'ipv6' | 'dns' | 'advanced';
const TABS: [DetailTab, string][] = [
  ['overview', tk('Overview')],
  ['configuration', tk('Configuration')],
  ['ipv4', 'IPv4'],
  ['ipv6', 'IPv6'],
  ['dns', 'DNS'],
  ['advanced', tk('Advanced')],
];
const TONE = { Connected: 'green', Disconnected: 'red', Disabled: 'gray' } as const;
const BACKEND: Record<string, string> = { netplan: 'netplan', NetworkManager: 'NetworkManager', 'systemd-networkd': 'systemd-networkd', ifupdown: 'ifupdown (/etc/network/interfaces)', wicked: 'wicked', unraid: 'Unraid network.cfg' };

/** Files the page can open in the /etc editor (NetworkManager keyfiles hold Wi-Fi keys and stay closed). */
export const editableFile = (p: string | null | undefined) => !!p && p.startsWith('/etc/') && !p.startsWith('/etc/NetworkManager/system-connections/');

/** Selected interface: overview with live traffic, its saved configuration, addresses, DNS and advanced settings. */
export function InterfaceDetailCard({
  i,
  cfg,
  dns,
  gateway,
  traffic,
  tab,
  canManage,
  busy,
  onTab,
  onAction,
  onOpenFile,
  onSaveMtu,
}: {
  i: NetInterface | undefined;
  cfg: InterfaceConfig | undefined;
  dns: DnsSettings | undefined;
  gateway: string | null;
  traffic: NetTrafficPoint[];
  tab: DetailTab;
  canManage: boolean;
  busy: DetailAction | null;
  onTab: (t: DetailTab) => void;
  onAction: (a: DetailAction) => void;
  onOpenFile: (path: string) => void;
  onSaveMtu: (mtu: number | null) => void;
}) {
  const st = i ? linkStatus(i) : null;
  const v4 = i?.ipv4[0];
  const ifDns = (dns?.servers ?? []).filter((s) => !s.iface || s.iface === i?.name).map((s) => s.address);
  return (
    <section className="lg:row-span-2 flex min-h-0 min-w-0 flex-col rounded-card border border-line bg-panel">
      <header className="flex h-[2.6rem] shrink-0 items-center gap-[0.6rem] px-[0.8rem]">
        <span className="flex h-[1.7rem] w-[1.7rem] items-center justify-center rounded-[0.3rem] border border-line-strong text-ink">
          <EthernetPort className="h-[1rem] w-[1rem]" />
        </span>
        <h2 className="min-w-0 flex-1 truncate text-[0.95rem] font-semibold text-white">{i ? `${i.name} (${i.typeLabel})` : tr('Select an interface')}</h2>
        {st && <StatusDot tone={TONE[st]}>{st}</StatusDot>}
      </header>
      <div role="tablist" className="mx-[0.7rem] grid shrink-0 grid-cols-6 overflow-hidden rounded-[0.35rem] border border-line">
        {TABS.map(([t, label]) => (
          <button key={t} role="tab" aria-selected={tab === t} type="button" onClick={() => onTab(t)} className={`h-[2.25rem] border-r border-line text-[0.76rem] last:border-r-0 ${tab === t ? 'bg-brand-deep text-white' : 'text-ink hover:text-white'}`}>
            {tr(label)}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-[0.7rem] pt-[0.8rem] pb-[0.6rem]">
        {!i ? (
          <p className="py-[2rem] text-center text-[0.8rem] text-muted">{tr('Select an interface in the list.')}</p>
        ) : tab === 'overview' ? (
          <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[13rem_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)] gap-x-[0.7rem]">
            <div className="lg:col-span-2 mb-[0.7rem] flex items-center gap-[0.8rem]">
              <KindIcon i={i} />
              <div className="min-w-0">
                <p className="text-[0.86rem] font-semibold text-white">{i.name}</p>
                <p className="truncate text-[0.74rem] text-ink">{i.model ?? (i.managedBy ? tr('Created by {managedBy}', { managedBy: i.managedBy }) : i.typeLabel)}</p>
                {i.driver && <p className="text-[0.74rem] text-ink">{tr('Driver: {driver}', { driver: i.driver })}</p>}
              </div>
            </div>
            <Rows
              rows={[
                ['Status', st && <StatusDot key="status" tone={TONE[st]}>{st}</StatusDot>],
                ['Connection Type', cfg ? (cfg.ipv4.method === 'dhcp' ? 'DHCP' : cfg.ipv4.method === 'static' ? 'Static' : cfg.ipv4.method === 'disabled' ? 'No IPv4' : v4?.dynamic ? 'DHCP' : 'Static') : '…'],
                ['IP Address', v4?.address ?? '-'],
                ['Subnet Mask', v4 ? prefixToMask(v4.prefix) : '-'],
                ['Gateway', gateway ?? '-'],
                ['DNS Servers', ifDns.slice(0, 3).join(', ') || '-'],
                ['MAC Address', i.mac ?? '-'],
                ['Link Speed', i.speedMbps ? `${speed(i.speedMbps)}${i.duplex ? ` (${i.duplex[0]!.toUpperCase()}${i.duplex.slice(1)} Duplex)` : ''}` : '-'],
                ['MTU', i.mtu],
              ]}
            />
            <TrafficChart points={traffic} />
          </div>
        ) : tab === 'configuration' ? (
          <div className="flex flex-col gap-[0.8rem]">
            {cfg?.readOnly && <p className="rounded-[0.35rem] border border-amber/40 bg-amber/10 px-[0.6rem] py-[0.45rem] text-[0.74rem] text-amber">{cfg.readOnly}</p>}
            <Rows
              rows={[
                ['Configured by', cfg?.backend ? BACKEND[cfg.backend] : '—'],
                ['Saved in', cfg?.source ?? (cfg?.backend ? 'Not saved yet (running settings shown)' : '—')],
                ['IPv4', cfg ? (cfg.ipv4.method === 'static' ? cfg.ipv4.addresses.join(', ') : cfg.ipv4.method.toUpperCase()) : '…'],
                ['Gateway', cfg?.ipv4.gateway ?? '-'],
                ['IPv6', cfg ? (cfg.ipv6.method === 'static' ? cfg.ipv6.addresses.join(', ') : cfg.ipv6.method === 'auto' ? 'Automatic (SLAAC)' : cfg.ipv6.method.toUpperCase()) : '…'],
                ['DNS', cfg?.dns.join(', ') || 'From DHCP / system-wide'],
                ['MTU', cfg?.mtu ?? 'Default'],
                ['Static routes', cfg?.routes.map((r) => `${r.to} → ${r.via}`).join(', ') || 'None'],
              ]}
            />
            <div className="flex gap-[0.6rem]">
              <Btn disabled={!canManage || !editableFile(cfg?.source)} onClick={() => cfg?.source && onOpenFile(cfg.source)} icon={<FileCog className="h-[0.9rem] w-[0.9rem]" />}>
                {tr('Open configuration file')}
              </Btn>
            </div>
          </div>
        ) : tab === 'ipv4' ? (
          <Table head={['Address', 'Subnet Mask', 'Type', 'Scope']} rows={i.ipv4.map((a) => [a.cidr, prefixToMask(a.prefix), a.dynamic ? 'DHCP' : 'Static', a.scope])} empty={tr('No IPv4 address')} />
        ) : tab === 'ipv6' ? (
          <Table head={['Address', 'Type', 'Scope']} rows={i.ipv6.map((a) => [a.cidr, a.dynamic ? 'Automatic' : a.scope === 'link' ? 'Link-local' : 'Static', a.scope])} empty={cfg?.ipv6.method === 'disabled' ? tr('IPv6 is turned off on this interface') : tr('No IPv6 address')} />
        ) : tab === 'dns' ? (
          <div className="flex flex-col gap-[0.8rem]">
            <Table head={['DNS Server', 'Source', 'Status']} rows={(dns?.servers ?? []).filter((s) => !s.iface || s.iface === i.name).map((s) => [s.address, s.iface ? `DHCP (${s.iface})` : s.configured ? 'System-wide' : 'Resolver', s.reachable == null ? '—' : <StatusDot key="status" tone={s.reachable ? 'green' : 'red'}>{s.reachable ? tr('Active') : tr('No answer')}</StatusDot>])} empty={tr('No DNS servers')} />
            <Rows rows={[['Search domains', dns?.searchDomains.join(' ') || 'None'], ['Resolver', dns ? `${dns.manager} (${dns.configPath})` : '…']]} />
          </div>
        ) : (
          <AdvancedTab key={i.name} i={i} cfg={cfg} canManage={canManage} onSaveMtu={onSaveMtu} />
        )}
      </div>
      <InterfaceActions i={i} canManage={canManage} busy={busy} onAction={onAction} />
    </section>
  );
}
