// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { BookOpen } from 'lucide-react';
import { useIsClient } from '@/lib/use-is-client';
import { ProfileCard } from './profile-card';
import { t } from '@/lib/i18n';

/** How to call the API with a personal key. */
export function ApiUsageCard({ className }: { className?: string }) {
  const origin = useIsClient() ? window.location.origin : '';
  return (
    <ProfileCard title={t('Using your key')} className={className}>
      <p className="mt-[0.7rem] text-[0.82rem] text-ink-2">{t("Send it as a Bearer token. A key acts as you, with your role's permissions.")}</p>
      <pre className="scrollbar-thin mt-[0.7rem] overflow-x-auto rounded-[0.4rem] border border-line bg-[#020b18] px-[0.8rem] py-[0.65rem] font-mono text-[0.76rem] leading-[1.25rem] text-ink-2">
        <span className="text-green">curl</span> {origin}/api/v1/me \{'\n'}
        {'  '}-H <span className="text-amber">&quot;Authorization: Bearer tsk_…&quot;</span>
      </pre>
      <a href="/api/docs" target="_blank" rel="noreferrer" className="mt-[0.7rem] inline-flex items-center gap-[0.4rem] text-[0.82rem] text-link hover:underline">
        <BookOpen className="h-[0.9rem] w-[0.9rem]" /> {t('Open the API docs: every route and what it takes')}
      </a>
      <p className="mt-[0.7rem] text-[0.78rem] text-muted">{t('Revoke a key the moment it may have leaked. Every create and revoke is written to the audit log.')}</p>
    </ProfileCard>
  );
}
