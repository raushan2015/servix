// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CreatedApiKey, Me } from '@servix/types';
import { useState } from 'react';
import { ApiKeySecretDialog } from '../api-key-secret-dialog';
import { ApiKeysCard } from '../api-keys-card';
import { ApiUsageCard } from '../api-usage-card';
import { CreateApiKeyCard } from '../create-api-key-card';

export function ApiAccessTabPanel({ me, now }: { me: Me; now: number }) {
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-[0.95rem]">
      <ApiKeysCard user={me.user} now={now} />
      <div className="flex min-h-0 flex-col gap-[0.95rem]">
        <CreateApiKeyCard onCreated={setCreated} />
        <ApiUsageCard className="flex-1" />
      </div>
      {created && <ApiKeySecretDialog apiKey={created} onClose={() => setCreated(null)} />}
    </div>
  );
}
