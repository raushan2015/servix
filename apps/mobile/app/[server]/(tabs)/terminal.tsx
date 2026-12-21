// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { useCurrentServer } from '@/features/servers/server-context';
import { TerminalView } from '@/features/terminal/terminal-view';
import { t } from '@/lib/i18n';

export default function TerminalTabScreen() {
  const { effectiveServerKey } = useCurrentServer();
  return (
    <RemoteScreenGate feature={t('Terminal')} showBack={false} requiredScope="terminal:access">
      <TerminalView key={effectiveServerKey} />
    </RemoteScreenGate>
  );
}
