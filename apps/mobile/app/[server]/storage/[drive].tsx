// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { DriveDetailView } from '@/features/server-storage/drive-detail-view';
import { t } from '@/lib/i18n';

export default function DriveDetailScreen() {
  const { drive } = useLocalSearchParams<{ drive: string }>();
  return (
    <RemoteScreenGate feature={t('Storage')} requiredScope="storage:read" requiresRemoteAdmin>
      <DriveDetailView driveName={drive ?? 'sda'} />
    </RemoteScreenGate>
  );
}
