// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DockerView } from '@/features/server-docker/docker-view';
import { useCurrentServer } from '@/features/servers/server-context';

export default function DockerContainersScreen() {
  const router = useRouter();
  const { serverId } = useCurrentServer();
  const { tab } = useLocalSearchParams<{ tab?: 'overview' | 'containers' | 'images' | 'volumes' | 'networks' }>();

  return (
    <DockerView
      serverId={serverId}
      initialTab={tab ?? 'overview'}
      onOpenContainer={(containerId) => {
        router.push(`/${serverId}/docker/${containerId}`);
      }}
    />
  );
}
