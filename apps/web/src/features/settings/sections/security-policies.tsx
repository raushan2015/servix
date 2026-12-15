// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ChatPolicyCard } from '@/features/chat/components/chat-policy-card';
import { useMe } from '@/features/profile/api/queries';
import { SectionCard } from './section-card';
import { t } from '@/lib/i18n';

/** Security Policies: how much AI Chat may do on the server without asking first, then the policies still to come. */
export function SecurityPoliciesSection() {
  const canManage = useMe().data?.permissions.includes('server:manage') ?? false;
  return (
    <div className="grid grid-cols-1 gap-[1rem] lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      {canManage && <ChatPolicyCard />}
      <SectionCard title={t('Access control')}>
        <p className="text-[0.82rem] text-ink-2">{t('Sign-in methods and sessions live under Authentication; permissions under Users & Roles. Everything done on the server — from the panel, the terminal or AI Chat — is written to the Audit Logs.')}</p>
      </SectionCard>
    </div>
  );
}
