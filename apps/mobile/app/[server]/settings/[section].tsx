import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { ServerSettingsSectionView } from '@/features/server-settings/server-settings-section-view';
import { t } from '@/lib/i18n';

export default function ServerSettingsSectionScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  return (
    <RemoteScreenGate feature={t('Server Settings')}>
      <ServerSettingsSectionView section={section ?? 'system'} />
    </RemoteScreenGate>
  );
}
