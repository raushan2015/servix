// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { StorageView } from '@/features/server-storage/storage-view';
import { t } from '@/lib/i18n';

export default function StorageScreen() {
  return (
    <RemoteScreenGate feature={t('Storage')} requiredScope="storage:read" requiresRemoteAdmin>
      <StorageView />
    </RemoteScreenGate>
  );
}
