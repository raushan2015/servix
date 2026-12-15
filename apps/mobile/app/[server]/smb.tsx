// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { SmbView } from '@/features/server-smb/smb-view';
import { t } from '@/lib/i18n';

export default function SmbScreen() {
  return (
    <RemoteScreenGate feature={t('SMB Shares')} requiredScope="smb:read" requiresRemoteAdmin>
      <SmbView />
    </RemoteScreenGate>
  );
}
