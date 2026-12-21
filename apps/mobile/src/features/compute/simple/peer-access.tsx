// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputePeerGrantView } from '@servix/types';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { useCurrentServer } from '@/features/servers/server-context';
import { t } from '@/lib/i18n';
import { useChangeAccess } from '../api/use-change-access';
import { acceptsContainers, changeContainerGrant, revokeInput } from './model';
import { ui } from './styles';

export function PeerAccess({ grant, edit, manageMoves }: { grant: ComputePeerGrantView; edit: boolean; manageMoves: boolean }) {
  const { serverId, server, activePeer, isRemotePeer } = useCurrentServer();
  const [confirm, setConfirm] = useState(false);
  const change = useChangeAccess(serverId);
  return <View style={ui.item}>
    <Text style={ui.body}>{grant.peerDisplayName} · {t('Allowed')}</Text>
    {manageMoves && !confirm && <Button variant="secondary" disabled={change.isPending}
      label={acceptsContainers(grant) ? t('Block Docker app moves from {name}', { name: grant.peerDisplayName })
        : t('Allow Docker app moves from {name}', { name: grant.peerDisplayName })}
      onPress={() => change.mutate(changeContainerGrant(grant))} />}
    {change.isError && <Text style={ui.warn}>{change.error.message}</Text>}
    {edit && (confirm ? <>
      <Text style={ui.bold}>{t('Remove access for {name}?', { name: grant.peerDisplayName })}</Text>
      <Text style={ui.body}>{t('This cancels reserved work on {server} and may interrupt running tasks. The servers stay connected.',
        { server: isRemotePeer ? activePeer?.displayName ?? t('Remote Server') : server.name })}</Text>
      <Button label={t('Remove access')} variant="danger" loading={change.isPending} onPress={() => change.mutate(revokeInput(grant))} />
      <Button label={t('Cancel')} variant="secondary" disabled={change.isPending} onPress={() => setConfirm(false)} />
    </> : <Button label={t('Remove access')} variant="secondary" onPress={() => setConfirm(true)} />)}
  </View>;
}
