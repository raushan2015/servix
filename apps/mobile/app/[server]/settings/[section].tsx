import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ServerSettingsSectionView } from '@/features/server-settings/server-settings-section-view';

export default function ServerSettingsSectionScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  return <ServerSettingsSectionView section={section ?? 'system'} />;
}
