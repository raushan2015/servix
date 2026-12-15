// Author: RAUSHAN KUMAR CHAUDHARY
import type { Metadata } from 'next';
import Link from 'next/link';
import { InfoPage } from '@/components/legal/info-page';
import { t } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Data Deletion' };

export default function DataDeletionPage() {
  return (
    <InfoPage
      current="data-deletion"
      title={t('Data Deletion')}
      subtitle={t('How to delete your account and personal data from Servix and the Servix mobile app.')}
    >
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('1. Self-Hosted Architecture')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t(
            'Servix is a self-hosted Linux server management platform. Your server accounts, metrics, files, terminal history, automations and AI Chat history are stored strictly on your own Linux server — never on TECHSHAN servers.',
          )}
        </p>
      </section>

      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('2. Delete Data on the Servix Mobile App')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t(
            'To immediately remove all locally stored session tokens, saved credentials and encrypted cache from your Android or iOS device, open the Servix app, go to Profile › Sign out, or remove the server from your Servers list (or uninstall the app).',
          )}
        </p>
      </section>

      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('3. Delete Your Account on This Server')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t(
            'Because each Servix installation is independently operated by its server owner, user accounts and associated records on this server can be permanently removed by an administrator under',
          )}{' '}
          <Link href="/settings" className="text-link hover:underline">
            {t('Settings › Members')}
          </Link>
          {t(', or by uninstalling Servix and removing its local PostgreSQL database on the host.')}
        </p>
      </section>

      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('4. Request Deletion of Support Data')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t(
            'To request deletion of any support correspondence associated with your email address at TECHSHAN (techshan.app), send an email from your registered address to',
          )}{' '}
          <a href="mailto:support@techshan.app?subject=Data%20Deletion%20Request" className="text-link hover:underline">
            support@techshan.app
          </a>{' '}
          {t('with the subject "Data Deletion Request". Verified requests are processed within 7 business days.')}
        </p>
      </section>
    </InfoPage>
  );
}
