// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { AiAgentsView } from '@/features/ai-agents/ai-agents-view';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { t } from '@/lib/i18n';

export default function AiAgentsScreen() {
  return (
    <RemoteScreenGate feature={t('AI Agents')} requiredScope="ai:agents">
      <AiAgentsView />
    </RemoteScreenGate>
  );
}
