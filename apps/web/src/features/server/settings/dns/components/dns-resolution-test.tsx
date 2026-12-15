// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Download, Play, Search } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { useTestDns } from '../api/actions/use-test-dns';
import { t } from '@/lib/i18n';

const Line = ({ label, value }: { label: string; value: string }) => (
  <div className="grid grid-cols-1 lg:grid-cols-[12rem_1fr] items-center gap-[1rem]">
    <span className="text-ink">{label}</span>
    <span className="truncate text-white" title={value}>
      {value}
    </span>
  </div>
);

/** Resolve any name on the host itself and show what came back. */
export function DnsResolutionTest() {
  const [name, setName] = useState('');
  const test = useTestDns();
  const r = test.data;
  const go = () => name.trim() && test.mutate(name.trim());
  const pill = 'inline-flex h-[1.5rem] items-center rounded-full border px-[0.6rem] text-[0.74rem]';

  return (
    <Panel title={t('DNS Resolution Test')} subtitle={t('Test name resolution and view DNS query results.')} icon={Download} className="min-h-0 shrink-0">
      <div className="flex flex-col gap-[0.8rem] px-[0.8rem] pb-[0.8rem]">
        <div className="flex gap-[0.8rem]">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-[0.6rem] h-[0.9rem] w-[0.9rem] -translate-y-1/2 text-ink-2" />
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && go()}
              placeholder={t('Host name to resolve, e.g. github.com')}
              className="h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-[#06142c] pr-[0.75rem] pl-[2rem] text-[0.85rem] text-white outline-none placeholder:text-muted focus:border-brand"
            />
          </div>
          <Btn variant="primary" icon={<Play className="h-[0.85rem] w-[0.85rem]" />} disabled={!name.trim() || test.isPending} onClick={go}>
            {test.isPending ? t('Resolving…') : t('Resolve')}
          </Btn>
        </div>

        {test.error && <p className="text-[0.78rem] text-red">{test.error.message}</p>}
        {!r && !test.error && <p className="text-[0.78rem] text-ink-2">{t('Enter a name and press Resolve. The lookup runs on this server, the same way its programs resolve names.')}</p>}
        {r && (
          <div className="mt-[0.3rem] flex flex-col gap-[0.6rem] text-[0.84rem]">
            <div className="mb-[0.2rem] flex items-center justify-between">
              <span className="font-medium text-white">{t('Results for: {name}', { name: r.name })}</span>
              <div className="flex items-center gap-[0.5rem]">
                <span className={`${pill} ${r.ok ? 'border-green/40 bg-green/15 text-green' : 'border-red/40 bg-red/15 text-red'}`}>
                  <span className={`mr-[0.3rem] h-[0.4rem] w-[0.4rem] rounded-full ${r.ok ? 'bg-green' : 'bg-red'}`} />
                  {r.result}
                </span>
                <span className={`${pill} border-line-strong text-ink`}>{t('{ms} ms', { ms: r.ms })}</span>
              </div>
            </div>
            <Line label={t('IP Address (IPv4):')} value={r.ipv4.join(', ') || '—'} />
            <Line label={t('IP Address (IPv6):')} value={r.ipv6.join(', ') || '—'} />
            <Line label={t('Canonical Name:')} value={r.canonical ?? '—'} />
            <Line label={t('DNS Servers:')} value={r.servers.join(', ') || '—'} />
            <Line label={t('Query Time:')} value={`${r.ms} ms`} />
            <Line label={t('Response Source:')} value={r.source} />
          </div>
        )}
      </div>
    </Panel>
  );
}
