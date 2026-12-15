// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { FilesView } from '@/features/server-files/files-view';
import { t } from '@/lib/i18n';

export default function FilesScreen() {
  return (
    <RemoteScreenGate feature={t('Files')} requiredScope="files:read" requiresRemoteAdmin>
      <FilesView />
    </RemoteScreenGate>
  );
}
