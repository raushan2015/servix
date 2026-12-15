// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CertificateInfo, CertificatesOverview } from '@servix/types';
import { Panel } from '../../components/panel';
import { useAcmeLogs } from '../api/use-acme-logs';
import { AcmeSettings } from './acme-settings';
import { CertificateList } from './certificate-list';
import { t } from '@/lib/i18n';

/** Everything certbot does on this host: its certificates, its settings and its recent activity. */
export function AcmeTab({ certificates, acme, selected, onSelect }: { certificates: CertificateInfo[]; acme: CertificatesOverview['acme'] | undefined; selected: string | null; onSelect: (id: string) => void }) {
  const { data: logs, isLoading } = useAcmeLogs();
  const mine = certificates.filter((c) => c.source === 'letsencrypt');

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-[0.8rem]">
      <div className="flex min-h-0 flex-col">
        <CertificateList certificates={mine} selected={selected} onSelect={onSelect} title={t("Let's Encrypt Certificates")} subtitle={t('Certificates certbot obtained and renews on this host.')} empty={t('certbot holds no certificates on this server — request one on the right.')} />
      </div>
      <div className="lg:row-span-2 flex min-h-0 flex-col">
        <AcmeSettings acme={acme} />
      </div>
      <Panel title={t('ACME Activity')} subtitle={t('The latest lines certbot logged on this host.')} tight>
        <div className="min-h-0 flex-1 overflow-auto px-[0.8rem] py-[0.5rem] font-mono text-[0.68rem] leading-[1.15rem] text-ink">
          {isLoading ? (
            <span className="text-ink-2">{t('Reading certbot activity…')}</span>
          ) : (logs ?? []).length === 0 ? (
            <span className="text-ink-2">{t('No ACME activity recorded on this host.')}</span>
          ) : (
            (logs ?? []).map((l, i) => (
              <div key={i} className="break-words whitespace-pre-wrap">
                {l.at && <span className="text-ink-2">{new Date(l.at).toLocaleString('en-US', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })} </span>}
                {l.message}
              </div>
            ))
          )}
        </div>
      </Panel>
    </div>
  );
}
