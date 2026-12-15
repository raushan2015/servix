// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { AutomationsView } from '@/features/automations/automations-view';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { t } from '@/lib/i18n';

export default function AutomationsScreen() {
  return (
    <RemoteScreenGate feature={t('Automation')} requiredScope="automation:read">
      <AutomationsView />
    </RemoteScreenGate>
  );
}
