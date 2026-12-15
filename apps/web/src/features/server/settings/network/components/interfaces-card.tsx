// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetInterface } from '@servix/types';
import { Bluetooth, Plus, RefreshCw, ShieldCheck, Wifi } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { StatusDot } from '../../components/status-dot';
import { addrSource, linkStatus, speed } from '../net-format';
import { InterfaceRowMenu, type InterfaceAction } from './interface-row-menu';
import { t } from '@/lib/i18n';

const TONE = { Connected: 'green', Disconnected: 'red', Disabled: 'gray' } as const;

/** Network Interfaces: every real interface with its state, address, speed and MAC. */
export function InterfacesCard({ rows, selected, canManage, refreshing, onSelect, onRefresh, onAdd, onAction, onWifi, onBluetooth, onVpn }: { rows: NetInterface[]; selected: string | null; canManage: boolean; refreshing: boolean; onSelect: (name: string) => void; onRefresh: () => void; onAdd: () => void; onAction: (i: NetInterface, a: InterfaceAction) => void; /** Set when the server has a Wi-Fi adapter. */ onWifi?: () => void; /** Set when the server has a Bluetooth adapter. */ onBluetooth?: () => void; onVpn: () => void }) {
  return (
    <Panel
      title={t('Network Interfaces')}
      tight
      actions={
        <>
          {onWifi && <Btn aria-label={t('Wi-Fi networks')} title={t('Wi-Fi networks')} onClick={onWifi} className="w-[2.3rem] px-0" icon={<Wifi className="h-[0.95rem] w-[0.95rem]" />} />}
          {onBluetooth && <Btn aria-label={t('Bluetooth devices')} title={t('Bluetooth devices')} onClick={onBluetooth} className="w-[2.3rem] px-0" icon={<Bluetooth className="h-[0.95rem] w-[0.95rem]" />} />}
          <Btn aria-label={t('VPN')} title={t('VPN: Tailscale and WireGuard')} onClick={onVpn} className="w-[2.3rem] px-0" icon={<ShieldCheck className="h-[0.95rem] w-[0.95rem]" />} />
          <Btn aria-label={t('Refresh interfaces')} onClick={onRefresh} className="w-[2.3rem] px-0" icon={<RefreshCw className={`h-[0.9rem] w-[0.9rem] ${refreshing ? 'animate-spin' : ''}`} />} />
          <Btn variant="primary" disabled={!canManage} onClick={onAdd} icon={<Plus className="h-[0.9rem] w-[0.9rem]" />}>
            {t('Add Interface')}
          </Btn>
        </>
      }
    >
      <div className="mx-[0.45rem] mt-[0.5rem] mb-[0.45rem] min-h-0 flex-1 overflow-y-auto rounded-[0.35rem] border border-line">
        <table className="w-full table-fixed text-left text-[0.74rem]">
          <colgroup>
            <col className="w-[3.7rem]" />
            <col className="w-[4rem]" />
            <col className="w-[5.6rem]" />
            <col className="w-[6rem]" />
            <col className="w-[4.1rem]" />
            <col className="w-[7.7rem]" />
            <col />
          </colgroup>
          <thead className="sticky top-0 z-[1] bg-[#0a1e3d] text-ink-2">
            <tr className="h-[2.15rem]">
              <th className="pl-[0.6rem] font-normal">{t('Name')}</th>
              <th className="font-normal">{t('Type')}</th>
              <th className="font-normal">{t('Status')}</th>
              <th className="font-normal">{t('IP Address')}</th>
              <th className="font-normal">{t('Speed')}</th>
              <th className="font-normal">{t('MAC Address')}</th>
              <th className="pr-[0.6rem] text-right font-normal">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((i) => {
              const st = linkStatus(i);
              const src = addrSource(i);
              return (
                <tr key={i.name} onClick={() => onSelect(i.name)} className={`h-[2.95rem] cursor-pointer border-t border-line ${selected === i.name ? 'bg-brand/10' : 'hover:bg-white/[0.03]'}`}>
                  <td className="truncate pl-[0.6rem] font-medium text-white" title={i.name}>
                    {i.name}
                  </td>
                  <td className="truncate text-ink" title={i.typeLabel}>
                    {i.typeLabel}
                  </td>
                  <td>
                    <StatusDot tone={TONE[st]}>{st}</StatusDot>
                  </td>
                  <td className="leading-[1.05rem] text-ink">
                    <div className="truncate" title={[...i.ipv4, ...i.ipv6.filter((a) => a.scope === 'global')].map((a) => a.cidr).join('\n')}>
                      {i.ipv4[0]?.address ?? i.ipv6.find((a) => a.scope === 'global')?.address ?? '-'}
                    </div>
                    {src && <div className="truncate">({src})</div>}
                  </td>
                  <td className="text-ink">{speed(i.speedMbps)}</td>
                  <td className="truncate text-ink">{i.mac ?? '-'}</td>
                  <td className="pr-[0.6rem] text-right" onClick={(e) => e.stopPropagation()}>
                    <InterfaceRowMenu i={i} canManage={canManage} onAction={(a) => onAction(i, a)} />
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={7} className="py-[1.5rem] text-center text-muted">
                  {t('Loading interfaces…')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
