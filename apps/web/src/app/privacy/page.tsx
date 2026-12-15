// Author: RAUSHAN KUMAR CHAUDHARY
import type { Metadata } from 'next';
import Link from 'next/link';
import { InfoPage } from '@/components/legal/info-page';
import { t } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Privacy' };

export default function PrivacyPage() {
  return (
    <InfoPage
      current="privacy"
      title={t('Privacy Policy')}
      subtitle={t('Servix runs on your own server — your data stays with you.')}
    >
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('1. Self-Hosted by Design')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('All accounts, server metrics, files, Docker containers, virtual machines, AI Chat history and audit logs live in the PostgreSQL database and folders on this server. Servix does not upload your server data or files to TECHSHAN.')}
        </p>
      </section>
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('2. Cookies & Sessions')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('Servix uses only strictly necessary first-party cookies: your sign-in session cookie, step-up confirmation and your chosen display language. No third-party analytics, advertising trackers or external fonts are loaded.')}
        </p>
      </section>
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('3. Encryption & Credentials')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('User passwords are hashed with Argon2id. Stored secrets (SMTP credentials, webhook tokens and two-factor authentication keys) are encrypted at rest with AES-256-GCM using a key unique to this server.')}
        </p>
      </section>
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('4. Network Connections')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('This server only contacts external services when needed for Servix release updates, OS package managers, container registries or AI CLI providers you have explicitly signed in to.')}
        </p>
      </section>
      <section id="data-deletion" className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('5. Mobile App & Data Deletion')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('The Servix mobile app connects directly to the servers you configure and stores session tokens and cached metrics only on your device. Signing out or removing a server immediately deletes all local app data. See')}{' '}
          <Link href="/data-deletion" className="text-link hover:underline">
            {t('Data Deletion')}
          </Link>{' '}
          {t('for full account and data deletion instructions, or email')}{' '}
          <a href="mailto:support@techshan.app?subject=Data%20Deletion%20Request" className="text-link hover:underline">
            support@techshan.app
          </a>
          .
        </p>
      </section>
    </InfoPage>
  );
}
