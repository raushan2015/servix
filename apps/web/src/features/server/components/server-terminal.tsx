// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useServerOverview } from '../api/queries';
import { TerminalDialog } from './terminal-dialog';

/** Open in Terminal from any My Server page: the terminal dialog once the server's details are known. */
export function ServerTerminal({ onClose }: { onClose: () => void }) {
  const system = useServerOverview('summary').data?.system;
  return system ? <TerminalDialog system={system} onClose={onClose} /> : null;
}
