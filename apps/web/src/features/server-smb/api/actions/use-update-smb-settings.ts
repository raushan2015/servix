// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbGlobalSettings } from '@servix/types';
import type { smbSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSmb } from '../invalidate';

/** Server-wide Samba settings. */
export function useUpdateSmbSettings() {
  return useScopedMutation<z.input<typeof smbSettingsSchema>, SmbGlobalSettings>(
    (serverId, input) =>
      serverAwareApi<SmbGlobalSettings>(serverId, '/server/smb/settings', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'smb-global',
        remoteActionLabel: 'Update Samba global settings',
      }),
    (qc, serverId) => invalidateSmb(qc, serverId),
  );
}
