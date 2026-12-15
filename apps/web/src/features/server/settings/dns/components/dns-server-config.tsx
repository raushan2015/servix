// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Activity, Check, Settings } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { TextInput } from '@/components/form/fields';
import type { DnsOverview } from '@servix/types';
import { useSetDns } from '../api/actions/use-set-dns';
import { useTestDns } from '../api/actions/use-test-dns';
import type { Report } from '../report';
import { t } from '@/lib/i18n';

const label = (ip: string): string => {
  if (/^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 'Local network';
  if (ip === '1.1.1.1' || ip === '1.0.0.1') return 'Cloudflare DNS';
  if (ip.startsWith('8.8.') || ip.startsWith('2001:4860')) return 'Google Public DNS';
  if (ip.startsWith('9.9.9.9')) return 'Quad9';
  if (ip === '100.100.100.100') return 'Tailscale MagicDNS';
  if (ip.startsWith('127.') || ip.startsWith('::1')) return 'This server (stub resolver)';
  return 'Upstream server';
};

/** Configure upstream DNS — the real servers this host uses, saved by the host agent. */
export function DnsServerConfig({ overview, canManage, report }: { overview: DnsOverview | undefined; canManage: boolean; report: Report }) {
  const setDns = useSetDns();
  const testDns = useTestDns();
  const real = overview?.servers ?? [];
  const [draft, setDraft] = useState<string[] | null>(null);

  const current = draft ?? [real[0]?.address ?? '', real[1]?.address ?? '', real[2]?.address ?? ''];
  const servers = current.filter((s) => s.trim());
  const dirty = draft != null && JSON.stringify(servers) !== JSON.stringify(real.map((r) => r.address));

  const dot = overview?.resolverSettings.dnsOverTls;

  const field = (i: number, title: string, hint: string | undefined) => (
    <div className="grid grid-cols-1 lg:grid-cols-[14rem_1fr_1fr] items-center gap-[1rem] text-[0.84rem]">
      <span className="text-ink">{title}</span>
      <TextInput
        value={current[i] ?? ''}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
          const next = [...current];
          next[i] = e.target.value;
          setDraft(next);
        }}
        placeholder="e.g. 1.1.1.1"
        disabled={!canManage}
      />
      <span className="truncate text-ink-2 text-[0.74rem]">{hint ?? (current[i] ? label(current[i]) : '—')}</span>
    </div>
  );

  return (
    <Panel
      title={t('DNS Server Configuration')}
      subtitle={t('Configure upstream DNS servers for name resolution. Managed by: {v1}', { v1: overview?.manager ?? '…' })}
      icon={Settings}
      className="min-h-0 shrink-0"
    >
      <div className="flex flex-col gap-[0.8rem] px-[0.8rem] pb-[0.8rem]">
        {real.length === 0 && <p className="text-[0.74rem] text-ink-2">{t('No upstream DNS server is configured on this host.')}</p>}

        {field(0, t('Primary DNS Server'), real[0]?.iface ? `on ${real[0].iface}${real[0].configured ? ' (set here)' : ' (from DHCP)'}` : undefined)}
        {field(1, t('Secondary DNS Server'), real[1]?.iface ? `on ${real[1].iface}${real[1].configured ? ' (set here)' : ' (from DHCP)'}` : undefined)}
        {field(2, t('Fallback DNS Server (Optional)'), real[2] ? undefined : t('leave empty for none'))}

        <div className="grid grid-cols-1 lg:grid-cols-[14rem_1fr] items-center gap-[1rem] text-[0.84rem]">
          <span className="text-ink">{t('Encrypted DNS')}</span>
          <span className="text-[0.74rem] text-ink-2">
            {overview?.resolverSettings.supported
              ? t('DNS over TLS: {v1} — change it under DNS Resolver Settings. systemd-resolved has no DNS over HTTPS.', { v1: dot === 'yes' ? 'always' : dot === 'opportunistic' ? 'opportunistic' : 'off' })
              : t('DNS over TLS / HTTPS needs an encrypting resolver (systemd-resolved, unbound, dnscrypt-proxy); none is managing DNS here.')}
          </span>
        </div>

        <div className="mt-[0.5rem] flex gap-[0.8rem]">
          <Btn variant="primary" icon={<Activity className="h-[0.85rem] w-[0.85rem]" />} className="flex-1 justify-center" onClick={() => void report(testDns.mutateAsync('ubuntu.com').then((r) => (r.ok ? r : Promise.reject(new Error(`Could not resolve ubuntu.com (${r.ms} ms)`)))), (r) => `Resolved ubuntu.com to ${r.ipv4[0] ?? r.ipv6[0]} in ${r.ms} ms via ${r.source}.`)} disabled={testDns.isPending}>
            {testDns.isPending ? t('Testing…') : t('Test DNS Servers')}
          </Btn>
          <Btn
            variant="primary"
            icon={<Check className="h-[0.85rem] w-[0.85rem]" />}
            className="flex-1 justify-center"
            disabled={!canManage || !dirty || setDns.isPending}
            onClick={() => void report(setDns.mutateAsync({ servers, searchDomains: overview?.searchDomains ?? [] }), t('DNS servers saved.')).then((ok) => ok && setDraft(null))}
          >
            {t('Apply Changes')}
          </Btn>
        </div>
      </div>
    </Panel>
  );
}
