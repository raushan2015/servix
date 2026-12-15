// Author: RAUSHAN KUMAR CHAUDHARY
import type { CertificatesOverview } from '@servix/types';
import { Clock, Globe, Shield, ShieldCheck, XCircle } from 'lucide-react';
import { StatTile } from '../../components/stat-tile';
import { t } from '@/lib/i18n';

export function CertificatesSummary({ data }: { data: CertificatesOverview | undefined }) {
  const s = data?.summary;
  return (
    <div className="grid lg:h-[5.5rem] shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[13.1rem_12.25rem_11.8rem_13.9rem_minmax(0,1fr)] gap-[0.75rem]">
      <StatTile
        icon={Shield}
        tone="blue"
        label={t('Total Certificates')}
        value={s?.total ?? '—'}
        sub={s ? t('{validCount} valid, {expiringCount} expiring, {expiredCount} expired', { validCount: s.validCount, expiringCount: s.expiringCount, expiredCount: s.expiredCount }) : ''}
        dense
      />
      <StatTile
        icon={ShieldCheck}
        tone="green"
        label={t('Valid')}
        value={s?.validCount ?? '—'}
        sub={t('Up to date')}
        dense
      />
      <StatTile
        icon={Clock}
        tone="amber"
        label={t('Expiring Soon')}
        value={s?.expiringCount ?? '—'}
        sub={t('Within 30 days')}
        dense
      />
      <StatTile
        icon={XCircle}
        tone="red"
        label={t('Expired')}
        value={s?.expiredCount ?? '—'}
        sub={t('Needs renewal')}
        dense
      />
      <StatTile
        icon={Globe}
        tone="blue"
        label={t('Domains Covered')}
        value={s?.domainsCovered ?? '—'}
        sub={s?.domainsList ?? ''}
        dense
      />
    </div>
  );
}
