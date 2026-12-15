// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { useNow } from '@/lib/use-now';
import { cardBySlug } from './settings-registry';
import { AboutLicenseSection } from './sections/about-license';
import { AuditLogsSection } from './sections/audit-logs';
import { AuthenticationSection } from './sections/authentication';
import { CompanyProfileSection } from './sections/company-profile';
import { DataPrivacySection } from './sections/data-privacy';
import { DatabaseBackupSection } from './sections/database-backup';
import { EmailNotificationsSection } from './sections/email-notifications';
import { GeneralSettingsSection } from './sections/general-settings';
import { SecurityPoliciesSection } from './sections/security-policies';
import { SystemUpdatesSection } from './sections/system-updates';
import { UsersRolesSection } from './sections/users-roles';
import { ServixConnectView } from '@/features/connect/components/servix-connect-view';
import { t } from '@/lib/i18n';

/** /settings/<slug> — one settings destination under the Settings breadcrumb. */
export function SettingsSectionView({ slug }: { slug: string }) {
  const card = cardBySlug(slug)!;
  const now = useNow()?.getTime() ?? 0;
  const body = {
    'company-profile': <CompanyProfileSection />,
    general: <GeneralSettingsSection />,
    'users-roles': <UsersRolesSection now={now} />,
    'audit-logs': <AuditLogsSection />,
    authentication: <AuthenticationSection />,
    'data-privacy': <DataPrivacySection />,
    'security-policies': <SecurityPoliciesSection />,
    'database-backup': <DatabaseBackupSection />,
    'about-license': <AboutLicenseSection />,
    'email-notifications': <EmailNotificationsSection />,
    'system-updates': <SystemUpdatesSection />,
    'servix-connect': <ServixConnectView />,
  }[slug];

  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-span-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.45rem]">
      <Link href="/settings" className="flex w-fit items-center gap-[0.2rem] text-[0.8rem] text-link hover:underline">
        <ChevronLeft className="h-[0.9rem] w-[0.9rem]" /> {t('Settings')}
      </Link>
      <h1 className="mt-[0.3rem] text-[1.85rem] leading-[2.2rem] font-bold text-white">{card.title}</h1>
      <p className="mt-[0.2rem] text-[0.95rem] text-ink-2">{card.description}</p>
      <div className="scrollbar-thin mt-[1.1rem] min-h-0 flex-1 overflow-y-auto pr-[0.3rem] pb-[1rem]">{body}</div>
    </section>
  );
}
