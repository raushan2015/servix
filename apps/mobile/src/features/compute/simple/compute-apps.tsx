// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { useCurrentServer } from '@/features/servers/server-context';
import { t } from '@/lib/i18n';
import { useMobileComputePool, useMobileComputeScheduler, useMobileComputeServices } from '../api/queries';
import { AppCopies } from './app-copies';
import { type AdminPage, appControls, nodeInfo } from './model';
import { RunningContainers } from './running-containers';
import { MoveApp } from './move-app';
import { ui } from './styles';
import { useComputeAccess } from './use-compute-access';

export function ComputeApps({ open }: { open: (id: AdminPage) => void }) {
  const { serverId, allowed, me } = useComputeAccess();
  const { isRemotePeer, hasScope } = useCurrentServer();
  const read = allowed('compute:workloads:read');
  const apps = useMobileComputeServices(serverId, read);
  const sched = useMobileComputeScheduler(serverId, allowed('compute:assistance:monitor'));
  const config = !sched.isError ? sched.data : undefined;
  const move = !isRemotePeer && allowed('compute:migrations:manage') && allowed('compute:migrations:read');
  const pool = useMobileComputePool(serverId, move);
  const peers = pool.data?.nodes.filter(n => !n.isLocal && n.peerId && nodeInfo(n, t).online) ?? [];
  const docker = me?.permissions.includes('server:read') && me.areas.includes('docker') && (!isRemotePeer || hasScope('docker:read'));
  return <>
    {docker && <RunningContainers serverId={serverId} open={open} peers={peers} revision={config?.configRevision}
      canMove={move && !!me?.permissions.includes('server:manage')} enabled={!!config?.migrationEnabled && !!config.resourceSharingEnabled} />}
    <Text style={ui.body}>{t('Keep important apps online by running extra copies on connected servers.')}</Text>
    {!read || apps.isError ? <Text style={ui.body}>{t('Apps unavailable')}</Text> :
      !apps.data ? <Text style={ui.body}>{t('Loading…')}</Text> :
      !apps.data.length ? <View style={ui.card}>
        <Text style={ui.heading}>{t('Copies on other servers')}</Text>
        <Text style={ui.body}>{t('An administrator can register apps that do not store data on this server.')}</Text>
      </View> : apps.data.map(app => {
        const { remote, max, ready } = appControls(app, config);
        return <View key={app.id} style={ui.card}>
          <Text style={ui.heading}>{app.name}</Text>
          <Text style={ui.body}>{app.enabled ? t('Healthy copies · {count}', { count: app.healthyReplicaCount }) : t('Disabled')}</Text>
          {app.enabled && (!ready ?
            <Button label={t('Review settings for running copies on other servers')} variant="secondary" onPress={() => open('scheduler')} /> : <>
              {allowed('compute:services:manage') && <AppCopies key={remote} app={app} remote={remote} max={max} />}
              {move && config?.migrationEnabled && <MoveApp key={config.configRevision} targetId={app.id} peers={peers} revision={config.configRevision} />}
            </>)}
        </View>;
      })}
    <Button label={t('App settings')} variant="secondary" onPress={() => open('services')} />
    <Button label={t('Move history')} variant="secondary" onPress={() => open('migrations')} />
  </>;
}
