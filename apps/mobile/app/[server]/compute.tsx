// Author: RAUSHAN KUMAR CHAUDHARY
import { useCurrentServer } from '@/features/servers/server-context';
import { useMobileServerApi } from '@/lib/use-server-api';
import React from 'react';
import { ComputeView } from '@/features/compute/compute-view';

export default function ComputeScreen() {
  const { serverId } = useCurrentServer();
  const { scopeId } = useMobileServerApi(serverId);
  return <ComputeView key={scopeId} />;
}
