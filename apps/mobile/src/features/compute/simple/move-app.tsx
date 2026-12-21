// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeNodeSummary } from '@servix/types';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { useCurrentServer } from '@/features/servers/server-context';
import { t } from '@/lib/i18n';
import { useMobileExecuteMigration } from '../api/actions';
import { useCheckMove } from '../api/use-check-move';
import { containerMoveNotice, moveInput } from './model';
import { Options } from './options';
import { ui } from './styles';

export function MoveApp({ targetId, containerName, peers, revision }: { targetId: string; containerName?: string; peers: ComputeNodeSummary[]; revision: number }) {
  const { serverId } = useCurrentServer();
  const [id, setId] = useState('');
  const check = useCheckMove(serverId);
  const move = useMobileExecuteMigration(serverId);
  const target = peers.find(p => p.peerId === id);
  const input = moveInput(targetId, id, revision, containerName ? 'container' : 'service');
  const busy = check.isPending || move.isPending;
  return <View style={ui.item}>
    <Text style={ui.heading}>{containerName ? t('Move {name}', { name: containerName }) : t('Move an app')}</Text>
    {containerName && <Text style={ui.body}>{containerMoveNotice(t)}</Text>}
    <Text style={ui.body}>{t('Stop the old copy only after the new one is working.')}</Text>
    {move.isPending && <Text style={ui.body}>{t('Moving the app…')}</Text>}
    {!peers.length ? <Text style={ui.body}>{t('No other servers online')}</Text> :
      <Options labels={Object.fromEntries(peers.map(p => [p.peerId!, p.serverName]))} value={target ? id : undefined}
        disabled={busy} choose={value => { setId(value); check.reset(); move.reset(); }} />}
    <Button label={t('Check first')} variant="secondary" loading={check.isPending} disabled={busy || !target}
      onPress={() => { move.reset(); check.mutate(input); }} />
    {target && check.data?.compatible && <Button label={t('Move to {name}', { name: target.serverName })}
      disabled={busy || move.isSuccess} loading={move.isPending} onPress={() => move.mutate(input)} />}
    {check.data && !check.data.compatible && <Text style={ui.warn}>{check.data.reason}</Text>}
    {(check.error || move.error) && <Text style={ui.warn}>{(check.error ?? move.error)?.message}</Text>}
    {move.data && move.data.state !== 'completed' && <Text style={ui.body}>{move.data.error || t('Check move history for the result.')}</Text>}
    {move.data?.state === 'completed' && <Text style={ui.body}>{t('Move complete')}</Text>}
  </View>;
}
