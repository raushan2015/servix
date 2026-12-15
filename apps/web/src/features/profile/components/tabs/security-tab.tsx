// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Me } from '@servix/types';
import { useApiKeys, useSessions } from '../../api/queries';
import type { ProfileTab } from '../../profile-tabs';
import { ChangePasswordCard } from '../change-password-card';
import { PasskeysCard } from '../passkeys-card';
import { SignInSummaryCard } from '../sign-in-summary-card';
import { TwoFactorCard } from '../two-factor-card';

export function SecurityTabPanel({ me, now, onOpen }: { me: Me; now: number; onOpen: (tab: ProfileTab) => void }) {
  const sessions = useSessions();
  const keys = useApiKeys();
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,0.957fr)_minmax(0,1fr)] gap-[0.95rem]">
      <div className="flex min-h-0 flex-col gap-[0.95rem]">
        <ChangePasswordCard />
        <PasskeysCard className="flex-1" />
      </div>
      <div className="flex min-h-0 flex-col gap-[0.95rem]">
        <TwoFactorCard user={me.user} className="flex-1" />
        <SignInSummaryCard me={me} now={now} sessions={sessions.data?.sessions.length} apiKeys={keys.data?.length} onOpen={onOpen} className="flex-1" />
      </div>
    </div>
  );
}
