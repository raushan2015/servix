// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshConfig, SshServiceStatus } from '@servix/types';
import { Download, FileText, Power, RefreshCw, SquareTerminal } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { StatusDot } from '../../components/status-dot';
import { t } from '@/lib/i18n';

const input = 'h-[1.95rem] rounded-[0.3rem] border border-line-strong bg-[#06142c] px-[0.55rem] text-[0.76rem] text-white disabled:opacity-50';

/**
 * SSH Service: on/off at boot, port and listen address, version, and
 * restart/stop/logs. Offers to install OpenSSH when it is missing.
 */
export function SshServiceCard({ s, c, addresses, canManage, busy, onService, onSave, onInstall, onLogs }: { s: SshServiceStatus | undefined; c: SshConfig | null | undefined; addresses: string[]; canManage: boolean; busy: boolean; onService: (a: 'start' | 'stop' | 'restart' | 'enable' | 'disable') => void; onSave: (v: { port?: number; listenAddress?: string }) => void; onInstall: () => void; onLogs: () => void }) {
  const [port, setPort] = useState(String(c?.ports[0] ?? 22));
  const listen = c?.listenAddresses.find((a) => a !== '0.0.0.0' && a !== '::') ?? '0.0.0.0';
  const locked = !canManage || busy || !s?.installed;
  const portN = Number(port);
  const portOk = Number.isInteger(portN) && portN >= 1 && portN <= 65535;
  return (
    <Panel
      icon={SquareTerminal}
      title={t('SSH Service')}
      subtitle={t('Configure SSH daemon settings and manage remote access.')}
      tight
      className="lg:col-start-1 lg:row-start-1"
      actions={s && (s.installed ? <StatusDot tone={s.running ? 'green' : 'red'}>{s.running ? t('Running') : t('Stopped')}</StatusDot> : <StatusDot tone="amber">{t('Not installed')}</StatusDot>)}
    >
      {s && !s.installed ? (
        <div className="flex flex-1 flex-col items-start justify-center gap-[0.7rem] px-[0.9rem]">
          <p className="text-[0.8rem] text-ink">{t('The OpenSSH server is not installed on this server.')}</p>
          <Btn variant="primary" size="md" disabled={!canManage || !s.packageManager} onClick={onInstall} icon={<Download className="h-[0.9rem] w-[0.9rem]" />}>
            {t('Install OpenSSH server')}{s.packageManager ? ` (${s.packageManager})` : ''}
          </Btn>
        </div>
      ) : (
        <div className="flex flex-1 flex-col px-[0.9rem] pt-[0.55rem] pb-[0.8rem]">
          <div className="grid grid-cols-[7.8rem_minmax(0,1fr)] items-center gap-x-[0.8rem] gap-y-[0.55rem] text-[0.78rem]">
            <span className="text-ink">{t('Service Status')}</span>
            <span className="flex items-center gap-[0.6rem]">
              <Toggle label={t('SSH service on')} checked={!!s?.running && s.enabled !== false} disabled={locked} onChange={(on) => onService(on ? 'enable' : 'disable')} />
              <span className={s?.running ? 'text-green' : 'text-ink-2'}>
                {s?.enabled ? t('Enabled') : t('Disabled')} ({s?.running ? 'running' : 'stopped'})
              </span>
            </span>
            <span className="text-ink">{t('Port Number')}</span>
            <span className="flex items-center gap-[0.5rem]">
              <input aria-label={t('SSH port')} className={`${input} w-[6.4rem]`} value={port} disabled={locked} onChange={(e) => setPort(e.target.value.replace(/\D/g, ''))} />
              {c && portOk && portN !== c.ports[0] && (
                <Btn size="xs" variant="primary" disabled={locked} onClick={() => onSave({ port: portN })}>
                  {t('Save port')}
                </Btn>
              )}
            </span>
            <span className="text-ink">{t('Listen Address')}</span>
            <select aria-label={t('Listen address')} className={`${input} w-full`} value={listen} disabled={locked} onChange={(e) => onSave({ listenAddress: e.target.value })}>
              <option value="0.0.0.0">{t('All Interfaces (0.0.0.0)')}</option>
              {[...new Set([...addresses, ...(listen !== '0.0.0.0' ? [listen] : [])])].map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <span className="text-ink">{t('SSH Version')}</span>
            <span className="text-white">{s?.version ?? '—'}</span>
          </div>
          <div className="mt-auto grid grid-cols-[7.9rem_7.8rem_minmax(0,1fr)] gap-[0.7rem] pt-[0.7rem]">
            <Btn size="md" variant="primary" disabled={locked} onClick={() => onService('restart')} icon={<RefreshCw className={`h-[0.9rem] w-[0.9rem] ${busy ? 'animate-spin' : ''}`} />}>
              {t('Restart SSH')}
            </Btn>
            {s?.running ? (
              <Btn size="md" variant="danger" disabled={locked} onClick={() => onService('stop')} icon={<Power className="h-[0.9rem] w-[0.9rem]" />}>
                {t('Stop Service')}
              </Btn>
            ) : (
              <Btn size="md" variant="success" disabled={locked} onClick={() => onService('start')} icon={<Power className="h-[0.9rem] w-[0.9rem]" />}>
                {t('Start Service')}
              </Btn>
            )}
            <Btn size="md" onClick={onLogs} icon={<FileText className="h-[0.9rem] w-[0.9rem]" />}>
              {t('View Service Logs')}
            </Btn>
          </div>
        </div>
      )}
    </Panel>
  );
}
