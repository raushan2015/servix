// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { TailscalePeer } from '@servix/types';
import { poolDate } from '../../../backup/pool-format';
import { Badge, StatusDot } from '../../../components/status-dot';
import { t } from '@/lib/i18n';

const OS: Record<string, string> = {
  linux: 'Linux',
  windows: 'Windows',
  macOS: 'macOS',
  iOS: 'iOS',
  android: 'Android',
  tvOS: 'Apple TV',
};

/** The other devices of the tailnet: who is online, their addresses, and how this server talks to them. */
export function TailscaleDevices({ peers }: { peers: TailscalePeer[] }) {
  if (!peers.length)
    return (
      <p className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-ink-2">
        {t('No other device in this tailnet yet. Install Tailscale on a phone or laptop and sign in with the same account.')}
      </p>
    );
  const online = peers.filter((p) => p.online).length;
  return (
    <div>
      <p className="mb-[0.35rem] text-[0.74rem] text-ink-2">
        {peers.length} {t('other device')}{peers.length === 1 ? '' : 's'}, {online} {t('online')}
      </p>
      <div className="max-h-[13.5rem] overflow-y-auto rounded-[0.4rem] border border-line">
        {peers.map((p) => (
          <div
            key={p.id}
            className="flex items-center gap-[0.7rem] border-b border-white/5 px-[0.7rem] py-[0.38rem] text-[0.76rem] last:border-0"
          >
            <StatusDot tone={p.online ? 'green' : 'gray'} />
            <span className="w-[13rem] max-lg:max-w-full truncate text-white" title={p.dnsName}>
              {p.name}
            </span>
            <span className="w-[8.5rem] font-mono text-ink-2 select-all">{p.addresses[0]}</span>
            <span className="w-[5rem] text-ink-2">{OS[p.os] ?? p.os}</span>
            <span className="min-w-0 flex-1 truncate text-ink-2">
              {p.online
                ? p.direct === true
                  ? t('Online · direct connection')
                  : p.direct === false
                    ? t('Online · through a relay')
                    : t('Online')
                : p.lastSeen
                  ? t('Last seen {v1}', { v1: poolDate(p.lastSeen) })
                  : t('Offline')}
            </span>
            {p.exitNode ? (
              <Badge tone="green">{t('Exit node in use')}</Badge>
            ) : p.exitNodeOption ? (
              <Badge tone="gray">{t('Offers exit node')}</Badge>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
