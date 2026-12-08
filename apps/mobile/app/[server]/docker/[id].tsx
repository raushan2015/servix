import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ContainerDetailView } from '@/features/server-docker/container-detail-view';
import { useCurrentServer } from '@/features/servers/server-context';

export default function DockerContainerDetailScreen() {
  const router = useRouter();
  const { serverId } = useCurrentServer();
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <ContainerDetailView
      serverId={serverId}
      containerId={id ?? ''}
      onRemoved={() => {
        router.replace(`/${serverId}/docker` as never);
      }}
    />
  );
}
