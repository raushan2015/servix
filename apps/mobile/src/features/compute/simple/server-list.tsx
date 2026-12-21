// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/button';
import { useCurrentServer } from '@/features/servers/server-context';
import { t } from '@/lib/i18n';
import { useMobileComputePool } from '../api/queries';
import { nodeInfo } from './model';
import { ui } from './styles';
import { useComputeAccess } from './use-compute-access';

export function ServerList({ compact = false }: { compact?: boolean }) {
  const { serverId, me } = useComputeAccess();
  const { activePeerId, trustedPeers, setActivePeerId } = useCurrentServer();
  const pool = useMobileComputePool(serverId);
  const router = useRouter();
  const nodes = pool.data?.nodes ?? [];
  return <>
    <View style={ui.card}>
      {compact ? <Text style={ui.heading}>{t('Your servers')}</Text> :
        <Text style={ui.body}>{t('Connected servers can help each other when one gets busy.')}</Text>}
      {pool.isError ? <Button label={t('Retry')} onPress={() => void pool.refetch()} /> :
        !nodes.length ? <Text style={ui.body}>{pool.isPending ? t('Loading…') : t('No servers found')}</Text> :
        nodes.slice(0, compact ? 3 : undefined).map(n => {
          const info = nodeInfo(n, t);
          const selected = n.isLocal ? !activePeerId : !!n.peerId && n.peerId === activePeerId;
          const available = n.isLocal || (info.online && trustedPeers.some(p => p.id === n.peerId));
          return <View key={n.installationId} style={ui.item}>
            <View style={ui.line}>
              <Text style={ui.bold}>{n.serverName}</Text>
              <Text style={info.online ? ui.good : ui.warn}>{info.state}</Text>
            </View>
            <Text style={ui.hint}>{selected ? t('Selected') : n.isLocal ? t('Local server') : t('Connected server')}</Text>
            {!compact && <>
              {!!info.hardware && <Text style={ui.body}>{info.hardware}</Text>}<Text style={ui.body}>{info.sharing}</Text>
              {!selected && available && <Button variant="secondary" label={t('Select server')} onPress={() => setActivePeerId(n.isLocal ? null : n.peerId)} />}
            </>}
          </View>;
        })}
    </View>
    {!compact && me?.permissions.includes('connect:read') && <View style={ui.card}>
      <Text style={ui.heading}>{t('Add a server')}</Text>
      <Text style={ui.body}>{t('Both servers must approve the connection before they can work together.')}</Text>
      <Button size="lg" label={t('Manage connections')} onPress={() => router.push(`/${serverId}/connect` as never)} />
    </View>}
  </>;
}
