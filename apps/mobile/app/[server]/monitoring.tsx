// Author: RAUSHAN KUMAR CHAUDHARY
import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { t } from '@/lib/i18n';

export default function MonitoringRedirectScreen() {
  const { server } = useLocalSearchParams<{ server: string }>();
  if (!server) return <Redirect href="/" />;
  return (
    <RemoteScreenGate feature={t('Monitoring')} requiredScope="system:config" requiresRemoteAdmin>
      <Redirect href={`/${server}/settings/monitoring`} />
    </RemoteScreenGate>
  );
}
