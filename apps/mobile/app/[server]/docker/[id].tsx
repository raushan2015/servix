// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { RemoteScreenGate } from '@/features/connect/components/remote-screen-gate';
import { ContainerDetailView } from '@/features/server-docker/container-detail-view';
import { useCurrentServer } from '@/features/servers/server-context';
import { t } from '@/lib/i18n';

export default function DockerContainerDetailScreen() {
  const router = useRouter();
  const { serverId } = useCurrentServer();
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <RemoteScreenGate feature={t('Container Details')} requiredScope="docker:read">
      <ContainerDetailView
        serverId={serverId}
        containerId={id ?? ''}
        onRemoved={() => {
          router.replace(`/${serverId}/docker` as never);
        }}
      />
    </RemoteScreenGate>
  );
}
