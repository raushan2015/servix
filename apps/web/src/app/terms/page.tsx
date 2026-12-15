// Author: RAUSHAN KUMAR CHAUDHARY
import type { Metadata } from 'next';
import { InfoPage } from '@/components/legal/info-page';
import { t } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Terms' };

export default function TermsPage() {
  return (
    <InfoPage
      current="terms"
      title={t('Terms of Use')}
      subtitle={t('Servix Open Source Software terms (AGPL-3.0-only).')}
    >
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('1. Open Source License')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('Servix is free, open-source software licensed under the GNU Affero General Public License v3.0 (AGPL-3.0-only). Every installation includes full access to all features with no trial limits or license keys.')}
        </p>
      </section>
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('2. Permitted Use & Redistribution')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('You may use, modify, and redistribute Servix in accordance with the GNU Affero General Public License v3.0 (AGPL-3.0-only). The Servix and TECHSHAN names and trademarks remain the property of TECHSHAN.')}
        </p>
      </section>
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('3. Server Administration & Backups')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('Servix performs real administrative actions on this host — including managing services, storage partitions, firewall rules, containers, virtual machines and AI Chat commands. Always maintain independent backups of critical data.')}
        </p>
      </section>
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('4. Disclaimer of Warranty')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('The software is provided "as is", without warranty of any kind, express or implied, including merchantability or fitness for a particular purpose, to the maximum extent permitted by applicable law.')}
        </p>
      </section>
    </InfoPage>
  );
}
