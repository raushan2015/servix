// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { SkillsView } from '@/features/skills/skills-view';
import { t } from '@/lib/i18n';

export default function SkillsScreen() {
  return (
    <RemoteScreenGate feature={t('Skills')} requiredScope="ai:agents">
      <SkillsView />
    </RemoteScreenGate>
  );
}
