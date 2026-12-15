// Author: RAUSHAN KUMAR CHAUDHARY
import type { Metadata } from 'next';
import Link from 'next/link';
import { InfoPage } from '@/components/legal/info-page';
import { t } from '@/lib/i18n';

export const metadata: Metadata = { title: 'Help' };

export default function HelpPage() {
  return (
    <InfoPage
      current="help"
      title={t('Help & Documentation')}
      subtitle={t('Quick guide to managing your server with Servix.')}
    >
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('Server Tools & Optional Packages')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('Features such as Docker, KVM Virtual Machines, SMB Shares, WireGuard, Tailscale and drive health tools use standard Linux packages on your host. Open')}{' '}
          <Link href="/server/settings/tools" className="text-link hover:underline">
            {t('Server Tools')}
          </Link>{' '}
          {t('to check which tools are installed and install any missing ones in one step.')}
        </p>
      </section>
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('AI Chat & AI Agents')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('Install and sign in to your preferred CLI agent under')}{' '}
          <Link href="/ai-agents" className="text-link hover:underline">
            {t('AI Agents')}
          </Link>
          {t(', then open')}{' '}
          <Link href="/chat" className="text-link hover:underline">
            {t('AI Chat')}
          </Link>{' '}
          {t('to inspect and manage your server in plain language. Every command is logged and destructive commands ask for your approval first.')}
        </p>
      </section>
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('Command-Line Management (servix)')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('From an SSH session on the server, run "servix status" to check the services, "servix url" to see the panel address, "sudo servix https <domain>" to enable automatic HTTPS, or "sudo servix update" to update to the latest release.')}
        </p>
      </section>
      <section className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[1.1rem]">
        <h2 className="text-[0.98rem] font-semibold text-white">{t('Step-Up Password Confirmation')}</h2>
        <p className="mt-[0.35rem] text-ink-2">
          {t('High-impact actions (installing packages, creating or deleting containers, editing system files, opening a shell) ask for your password once and unlock privileged actions for 3 hours.')}
        </p>
      </section>
    </InfoPage>
  );
}
