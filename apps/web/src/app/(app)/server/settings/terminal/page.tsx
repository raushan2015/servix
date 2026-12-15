// Author: RAUSHAN KUMAR CHAUDHARY
import { Metadata } from 'next';
import { TerminalView } from '@/features/server/settings/terminal/terminal-view';

export const metadata: Metadata = {
  title: 'Terminal | Settings',
};

export default function TerminalPage() {
  return <TerminalView />;
}
