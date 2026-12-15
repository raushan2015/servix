// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { TerminalView } from '@/features/terminal/terminal-view';
import { t } from '@/lib/i18n';

export default function TerminalScreen() {
  return (
    <RemoteScreenGate feature={t('Terminal')} requiredScope="terminal:access">
      <TerminalView />
    </RemoteScreenGate>
  );
}
