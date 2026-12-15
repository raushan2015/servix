// Author: RAUSHAN KUMAR CHAUDHARY
import { Metadata } from 'next';
import { ConfigurationFilesView } from '@/features/server/settings/configuration-files/configuration-files-view';

export const metadata: Metadata = {
  title: 'Configuration Files | Settings',
};

export default function ConfigurationFilesPage() {
  return <ConfigurationFilesView />;
}
