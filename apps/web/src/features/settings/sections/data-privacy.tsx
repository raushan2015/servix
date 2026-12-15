// Author: RAUSHAN KUMAR CHAUDHARY
import Link from 'next/link';
import { SectionCard } from './section-card';
import { t } from '@/lib/i18n';

/** What is stored, where, for how long, and how to get it out. */
export function DataPrivacySection() {
  const rows: [string, string][] = [
    ['Integration credentials', 'AES-256-GCM encrypted; only a masked hint is ever shown'],
    ['API keys', 'Stored as SHA-256 hashes; the secret is shown once'],
    ['Passwords', 'Hashed by Better Auth (scrypt); never logged'],
    ['Activity feed', 'Kept for the life of the workspace'],
    ['Audit log', 'Security events with actor and IP address'],
    ['HTTP request log', 'Last 50 requests, paths only (no query strings or bodies)'],
    ['Host metrics', 'Hourly averages for 26 hours'],
  ];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-[1rem]">
      <SectionCard title={t('Data Handling')}>
        <dl className="divide-y divide-line-soft">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-1 lg:grid-cols-[12rem_minmax(0,1fr)] py-[0.55rem] text-[0.84rem]">
              <dt className="text-ink">{k}</dt>
              <dd className="text-ink-2">{v}</dd>
            </div>
          ))}
        </dl>
      </SectionCard>
      <SectionCard title={t('Your Rights')}>
        <ul className="space-y-[0.7rem] text-[0.84rem]">
          <li>
            <Link href="/profile?tab=profile" className="text-link hover:underline">
              {t('Download my personal data')}
            </Link>
            <p className="text-[0.76rem] text-ink-2">{t('Profile › Quick Actions › Download My Data (JSON)')}</p>
          </li>
          <li>
            <Link href="/settings/database-backup" className="text-link hover:underline">
              {t('Export the settings of the panel')}
            </Link>
            <p className="text-[0.76rem] text-ink-2">{t('Database & Backup › Settings Export')}</p>
          </li>
          <li>
            <Link href="/settings/audit-logs" className="text-link hover:underline">
              {t('Review who did what')}
            </Link>
            <p className="text-[0.76rem] text-ink-2">{t('Every export is itself recorded in the audit log.')}</p>
          </li>
        </ul>
      </SectionCard>
    </div>
  );
}
