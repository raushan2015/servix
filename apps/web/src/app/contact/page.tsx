// Author: RAUSHAN KUMAR CHAUDHARY
import type { Metadata } from 'next';
import Link from 'next/link';
import { InfoPage } from '@/components/legal/info-page';
import { t } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Contact' };

export default function ContactPage() {
  return (
    <InfoPage
      current="contact"
      title={t('Contact & Support')}
      subtitle={t('Get help with your Servix installation.')}
    >
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('Email Support')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('For technical support, bug reports or general questions, reach out to')}{' '}
          <a href="mailto:support@techshan.app" className="text-link hover:underline">
            support@techshan.app
          </a>
          .
        </p>
      </section>
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('In-Panel Feedback')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('Once an outgoing mail server (SMTP) is configured under')}{' '}
          <Link href="/settings" className="text-link hover:underline">
            {t('Settings › Notifications')}
          </Link>
          {t(', you can also send feedback and diagnostics directly from the Feedback button in the top bar.')}
        </p>
      </section>
    </InfoPage>
  );
}
