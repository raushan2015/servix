// Author: RAUSHAN KUMAR CHAUDHARY
import { Metadata } from 'next';
import { AdvancedSettingsView } from '@/features/server/settings/advanced/advanced-view';

export const metadata: Metadata = {
  title: 'Advanced Settings',
};

export default function AdvancedSettingsPage() {
  return <AdvancedSettingsView />;
}
