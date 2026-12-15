// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { useSettingsOverview } from '../api/queries';
import { SectionCard } from './section-card';
import { TechshanAccountCard } from './techshan-account-card';
import { t } from '@/lib/i18n';

export function AboutLicenseSection() {
  const { data: overview } = useSettingsOverview();
  const rows = (list: [string, ReactNode][]) => (
    <dl className="space-y-[0.55rem] text-[0.84rem]">
      {list.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[9rem_minmax(0,1fr)]">
          <dt className="text-ink-2">{k}</dt>
          <dd className="break-words text-ink">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
  return (
    <div className="grid grid-cols-1 gap-[1rem] lg:grid-cols-2">
      <SectionCard title={t('SERVIX by TECHSHAN')}>
        {rows([
          [t('Version'), overview?.info.version],
          [t('Environment'), overview?.info.environment],
          [t('Database'), overview?.info.database],
        ])}
      </SectionCard>
      <SectionCard title={t('Open Source License')}>
        {rows([
          [t('License'), 'AGPL-3.0-only'],
          [t('Availability'), t('Free & Open Source')],
          [t('Author'), 'Raushan Kumar Chaudhary'],
          [
            t('Source'),
            <a
              key="source"
              href="https://github.com/raushan2015/servix"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand hover:underline"
            >
              github.com/raushan2015/servix
            </a>,
          ],
        ])}
        <p className="mt-[0.9rem] text-[0.78rem] text-ink-2">
          {t('Servix is free, open-source software licensed under the GNU Affero General Public License v3.0 (AGPL-3.0-only). All features are included with no trial limits, license keys, or subscriptions.')}
        </p>
        <p className="mt-[0.6rem] text-[0.76rem] text-muted">
          {t('Your server data, files, credentials, and AI conversations stay on your own machine. Only release version metadata is checked when looking for Servix updates.')}
        </p>
      </SectionCard>
      <div className="lg:col-span-2">
        <Suspense fallback={null}>
          <TechshanAccountCard />
        </Suspense>
      </div>
    </div>
  );
}
