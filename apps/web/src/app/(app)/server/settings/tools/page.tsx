// Author: RAUSHAN KUMAR CHAUDHARY
import { Metadata } from 'next';
import { ServerToolsView } from '@/features/server/settings/tools/tools-view';

export const metadata: Metadata = {
  title: 'Server Tools',
};

export default function ServerToolsPage() {
  return <ServerToolsView />;
}
