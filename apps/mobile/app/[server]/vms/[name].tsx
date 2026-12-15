// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { VmDetailView } from '@/features/server-vms/vm-detail-view';
import { useCurrentServer } from '@/features/servers/server-context';
import { t } from '@/lib/i18n';

export default function VmDetailScreen() {
  const router = useRouter();
  const { serverId } = useCurrentServer();
  const { name } = useLocalSearchParams<{ name: string }>();

  return (
    <RemoteScreenGate feature={t('VM Details')} requiredScope="vms:read" requiresRemoteAdmin>
      <VmDetailView
        vmName={name ?? ''}
        onDeleted={() => {
          router.replace(`/${serverId}/vms` as never);
        }}
      />
    </RemoteScreenGate>
  );
}
