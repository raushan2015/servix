// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationImportResult, AutomationLanguage } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useImportAutomations() {
  return useScopedMutation<
    { format: 'auto' | 'json' | 'cron' | 'script'; filename?: string; text: string; language?: AutomationLanguage },
    AutomationImportResult
  >(
    (serverId, body) =>
      withStepUp(() =>
        serverAwareApi<AutomationImportResult>(serverId, '/server/automations/import', {
          method: 'POST',
          body: JSON.stringify(body),
          targetResource: body.filename ?? body.format,
          remoteActionLabel: 'Import automations',
        }),
      ),
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
