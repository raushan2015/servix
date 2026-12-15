// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { consoleFontSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Console font. */
export function useSetConsoleFont() {
  return useScopedMutation<z.input<typeof consoleFontSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/system/locale/font', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.font,
        remoteActionLabel: `Set console font to ${input.font}`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
