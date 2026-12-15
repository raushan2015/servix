// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NtpServer, TimeSettings } from '@servix/types';
import { Clock3, Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { StatusDot } from '../../components/status-dot';
import { useServerClock } from './live-clock';
import { t as tr } from '@/lib/i18n';

const SERVICE: Record<string, string> = { 'systemd-timesyncd': 'systemd-timesyncd', chrony: 'chrony', ntpd: 'ntpd', openntpd: 'OpenNTPD' };
const zoneLabel = (z: string, at: Date) => {
  const abbr = new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'short' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value;
  return abbr && !/^GMT[+-]/.test(abbr) ? `${z} (${abbr})` : z;
};

/** Server clock, time zone, NTP on/off, the server list (checked = used) and the last sync. */
export function TimeDateCard({ t, readAt, zones, canManage, busy, onSync, onZone, onNtp, onServers }: { t?: TimeSettings; readAt: number; zones: string[]; canManage: boolean; busy: 'sync' | 'zone' | 'ntp' | 'servers' | null; onSync: () => void; onZone: (z: string) => void; onNtp: (on: boolean) => void; onServers: (list: NtpServer[]) => void }) {
  const now = useServerClock(t?.now, readAt);
  const [zone, setZone] = useState({ base: t?.timeZone ?? '', value: t?.timeZone ?? '' });
  const z = zone.base === (t?.timeZone ?? '') ? zone.value : (t?.timeZone ?? '');
  const [adding, setAdding] = useState<string | null>(null);
  const tz = t?.timeZone ?? 'UTC';
  const servers = t?.servers ?? [];
  const noService = t && !t.ntpService;
  const many = servers.length > 3;
  // Beside a scrolling list there is only room for the "+" (the names would be cut off otherwise).
  const addButton = (
    <Btn size="xs" disabled={!canManage} onClick={() => setAdding('')} title={tr('Add Server')} aria-label={tr('Add Server')} icon={<Plus className="h-[0.75rem] w-[0.75rem]" />}>
      {many ? null : tr('Add Server')}
    </Btn>
  );
  const toggle = (s: NtpServer) => onServers(servers.map((x) => (x.address === s.address ? { ...x, enabled: !x.enabled } : x)));
  const fmt = (o: Intl.DateTimeFormatOptions) => (now ? now.toLocaleString('en-US', { timeZone: tz, ...o }) : '');
  return (
    <Panel
      icon={Clock3}
      title={tr('Time & Date')} tight
     
      actions={
        <Btn size="md" disabled={!canManage || !t?.ntpService || busy === 'sync'} onClick={onSync} icon={<RefreshCw className={`h-[0.9rem] w-[0.9rem] text-brand-2 ${busy === 'sync' ? 'animate-spin' : ''}`} />}>
          {tr('Sync Now')}
        </Btn>
      }
    >
      <div className="mx-[0.8rem] mt-[0.5rem] mb-[0.55rem] flex min-h-0 flex-1 flex-col">
        <p className="text-[0.74rem] text-white">{tr('Current Date & Time')}</p>
        <p className="text-[1.05rem] leading-[1.4rem] font-semibold whitespace-pre text-white" suppressHydrationWarning>
          {now ? `${fmt({ month: 'short', day: 'numeric', year: 'numeric' })}  ${fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })}` : '—'}
        </p>
        <p className="text-[0.76rem] text-ink" suppressHydrationWarning>
          {now ? fmt({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : ''}
        </p>
        <label htmlFor="sys-tz" className="mt-[0.45rem] text-[0.74rem] text-white">
          {tr('Timezone')}
        </label>
        <div className="mt-[0.25rem] flex gap-[0.4rem]">
          <select id="sys-tz" value={z} disabled={!canManage} onChange={(e) => setZone({ base: t?.timeZone ?? '', value: e.target.value })} className="h-[1.8rem] min-w-0 flex-1 rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem] text-[0.76rem] text-white">
            {!zones.includes(z) && z && <option value={z}>{z}</option>}
            {zones.map((x) => (
              <option key={x} value={x}>
                {now ? zoneLabel(x, now) : x}
              </option>
            ))}
          </select>
          <Btn size="md" className="!h-[1.8rem] w-[3.9rem]" disabled={!canManage || !z || z === t?.timeZone || busy === 'zone'} onClick={() => onZone(z)}>
            {busy === 'zone' ? '…' : tr('Apply')}
          </Btn>
        </div>
        <div className="mt-[0.5rem] grid grid-cols-[9.2rem_minmax(0,1fr)_auto] items-center text-[0.74rem]">
          <span className="text-white">{tr('NTP Synchronization')}</span>
          {noService ? <span className="text-ink-2">{tr('No NTP client installed')}</span> : <StatusDot tone={t?.ntpEnabled ? 'green' : 'gray'}>{t?.ntpEnabled ? tr('Enabled') : tr('Disabled')}</StatusDot>}
          <Toggle checked={!!t?.ntpEnabled} disabled={!canManage || !t?.ntpService || busy === 'ntp'} onChange={onNtp} label={tr('NTP synchronization')} />
        </div>
        <div className="mt-[0.35rem] grid min-h-0 grid-cols-[9.2rem_minmax(0,1fr)] text-[0.74rem]">
          <span className="text-white">{tr('NTP Servers')}</span>
          <div className="relative min-w-0 space-y-[0.2rem]">
            {/* Three rows fit above "Last Sync"; a longer list scrolls and the button stays on the last visible row. */}
            <div className={many ? 'scrollbar-thin max-h-[3.85rem] space-y-[0.2rem] overflow-y-auto' : 'space-y-[0.2rem]'}>
              {servers.map((s, i) => (
                <div key={s.address} className="flex h-[1.15rem] items-center gap-[0.45rem]">
                  <label className={`flex min-w-0 flex-1 items-center gap-[0.45rem] text-white ${many && adding == null ? 'pr-[1.9rem]' : ''}`}>
                    <input type="checkbox" checked={s.enabled} disabled={!canManage || busy === 'servers'} onChange={() => toggle(s)} className="h-[0.85rem] w-[0.85rem] accent-brand-deep" />
                    <span className="truncate" title={s.address}>{s.address}</span>
                  </label>
                  {!many && i === servers.length - 1 && adding == null && addButton}
                </div>
              ))}
            </div>
            {many && adding == null && <div className="absolute right-0 bottom-0">{addButton}</div>}
            {!servers.length && t?.ntpService && <p className="text-ink-2">{t.defaultServers.length ? tr('Distro defaults: {v1}', { v1: t.defaultServers.join(', ') }) : tr('None configured')}</p>}
            {adding != null ? (
              <form
                className="flex gap-[0.3rem]"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!adding.trim()) return;
                  onServers([...servers, { address: adding.trim(), enabled: true }]);
                  setAdding(null);
                }}
              >
                <input ref={(el) => el?.focus()} value={adding} onChange={(e) => setAdding(e.target.value)} placeholder={tr('pool.ntp.org')} aria-label={tr('NTP server')} className="h-[1.6rem] min-w-0 flex-1 rounded-[0.3rem] border border-line-strong bg-[#071528] px-[0.4rem] text-[0.72rem] text-white" />
                <Btn type="submit" size="xs" variant="primary">
                  {tr('Add')}
                </Btn>
                <Btn size="xs" onClick={() => setAdding(null)}>
                  ✕
                </Btn>
              </form>
            ) : servers.length ? null : (
              <div className="flex justify-end">
                <Btn size="xs" disabled={!canManage || !t?.ntpService} onClick={() => setAdding('')} icon={<Plus className="h-[0.75rem] w-[0.75rem]" />}>
                  {tr('Add Server')}
                </Btn>
              </div>
            )}
          </div>
        </div>
        <div className="mt-auto grid grid-cols-[9.2rem_minmax(0,1fr)] gap-y-[0.15rem] border-t border-line-soft pt-[0.4rem] text-[0.74rem]">
          <span className="text-link">{tr('Last Sync')}</span>
          <span className="text-white" suppressHydrationWarning>{t?.lastSync ? new Date(t.lastSync).toLocaleString('en-US', { timeZone: tz, month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }) : '—'}</span>
          <span className="text-link">{tr('Sync Status')}</span>
          <span>
            {t?.synchronized == null ? (
              <span className="text-ink-2">{t?.ntpService ? tr('{v1} gives no status', { v1: SERVICE[t.ntpService] }) : '—'}</span>
            ) : (
              <StatusDot tone={t.synchronized ? 'green' : 'amber'}>{t.synchronized ? tr('Synchronized{v1}', { v1: t.lastDelayMs != null ? ` (${Math.round(t.lastDelayMs)} ms)` : '' }) : tr('Not synchronized')}</StatusDot>
            )}
          </span>
        </div>
      </div>
    </Panel>
  );
}
