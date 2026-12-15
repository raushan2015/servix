// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { WebSettingsView } from '@/features/web-settings/web-settings-view';
import { t } from '@/lib/i18n';

export default function WebSettingsScreen() {
  return (
    <RemoteScreenGate feature={t('Server Settings')}>
      <WebSettingsView />
    </RemoteScreenGate>
  );
}
