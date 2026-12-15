// Author: RAUSHAN KUMAR CHAUDHARY
import type { Metadata } from 'next';
import { DnsView } from '@/features/server/settings/dns/dns-view';

export const metadata: Metadata = {
  title: 'DNS & Host Resolution - Settings',
};

export default function DnsSettingsPage() {
  return <DnsView />;
}
