import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { VmDetailView } from '@/features/server-vms/vm-detail-view';
import { useCurrentServer } from '@/features/servers/server-context';

export default function VmDetailScreen() {
  const router = useRouter();
  const { serverId } = useCurrentServer();
  const { name } = useLocalSearchParams<{ name: string }>();

  return (
    <VmDetailView
      vmName={name ?? ''}
      onDeleted={() => {
        router.replace(`/${serverId}/vms` as never);
      }}
    />
  );
}
