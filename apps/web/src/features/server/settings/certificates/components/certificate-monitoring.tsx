// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CertificateInfo, CertificatesOverview } from '@servix/types';
import { Calendar } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { StatusDot } from '../../components/status-dot';
import { TextViewerDialog } from '../../components/text-viewer-dialog';
import { t } from '@/lib/i18n';

/** When each certificate expires and what, if anything, will renew it. */
function scheduleText(certificates: CertificateInfo[], acme: CertificatesOverview['acme'] | undefined): string {
  const how = (c: CertificateInfo) =>
    c.source === 'tailscale' ? 'renewed by Tailscale'
    : c.source === 'letsencrypt' ? (c.autoRenew ? 'renewed by certbot about 30 days before it expires' : 'NOT renewed automatically (switch Auto Renew on)')
    : 'renew by hand';
  const lines = [...certificates]
    .sort((a, b) => a.daysRemaining - b.daysRemaining)
    .map((c) => `${c.name}\n  ${c.status === 'Expired' ? `expired on ${c.validTo}` : `expires ${c.validTo} (in ${c.daysRemaining} days)`} — ${how(c)}`);
  const certbot = !acme?.installed ? 'certbot is not installed on this server.' : acme.schedule ? `certbot renewal check: ${acme.schedule}${acme.enabled ? ' (on)' : ' (off)'}` : 'certbot is installed, but nothing runs its renewals (switch ACME on).';
  return [certbot, '', ...(lines.length ? lines : ['No certificates found on this server.'])].join('\n');
}

export function CertificateMonitoring({ summary, certificates, acme }: { summary: CertificatesOverview['summary'] | undefined; certificates: CertificateInfo[]; acme: CertificatesOverview['acme'] | undefined }) {
  const [viewing, setViewing] = useState(false);
  return (
    <Panel title={t('Certificate Monitoring')} subtitle={t('Certificate expiry status and renewal schedule.')} tight>
      {viewing && <TextViewerDialog title={t('Renewal schedule')} fileName="renewal-schedule.txt" text={scheduleText(certificates, acme)} onClose={() => setViewing(false)} />}
      <div className="flex min-h-0 flex-1 flex-col px-[0.8rem] py-[0.8rem]">
        <div className="flex flex-col gap-[0.6rem] text-[0.74rem]">
          <div className="flex items-center justify-between">
            <StatusDot tone="green">{t('Valid certificates')}</StatusDot>
            <span className="font-medium text-green">{summary?.validCount ?? 0}</span>
          </div>
          <div className="flex items-center justify-between">
            <StatusDot tone="amber">{t('Expiring within 30 days')}</StatusDot>
            <span className="font-medium text-amber">{summary?.expiringCount ?? 0}</span>
          </div>
          <div className="flex items-center justify-between">
            <StatusDot tone="red">{t('Expired certificates')}</StatusDot>
            <span className="font-medium text-red">{summary?.expiredCount ?? 0}</span>
          </div>
        </div>

        <div className="mt-auto pt-[1rem]">
          <Btn icon={<Calendar className="h-[0.9rem] w-[0.9rem]" />} className="w-full justify-center" onClick={() => setViewing(true)}>{t('View Renewal Schedule')}</Btn>
        </div>
      </div>
    </Panel>
  );
}
