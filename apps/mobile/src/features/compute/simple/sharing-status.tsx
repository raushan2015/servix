// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Switch } from '@/components/switch';
import { useCurrentServer } from '@/features/servers/server-context';
import { t } from '@/lib/i18n';
import { useMobileToggleResourceSharing } from '../api/actions';
import { useMobileComputePolicy, useMobileComputePool, useMobileComputeScheduler } from '../api/queries';
import { type AdminPage, type SimplePage, selectedCapacity, sharingInfo, toggleCopy, usage } from './model';
import { ui } from './styles';
import { useComputeAccess } from './use-compute-access';

export function SharingStatus({ settings, go, open }: {
  settings: boolean; go: (id: SimplePage) => void; open: (id: AdminPage) => void;
}) {
  const { server, activePeerId, activePeer, isRemotePeer } = useCurrentServer();
  const { serverId, allowed } = useComputeAccess();
  const read = allowed('compute:assistance:monitor');
  const sched = useMobileComputeScheduler(serverId, read);
  const readPolicy = allowed('compute:policy:read');
  const policy = useMobileComputePolicy(serverId, readPolicy);
  const pool = useMobileComputePool(serverId, !readPolicy);
  const toggle = useMobileToggleResourceSharing(serverId);
  const [revision, confirm] = useState<number>();
  const [reclaim, setReclaim] = useState(false);
  const config = sched.data;
  if (!read || sched.isError || !config) return <View style={ui.card}>
    <Text style={ui.body}>{!read || sched.isError ? t('Sharing status unavailable') : t('Loading…')}</Text>
    {read && sched.isError && <Button label={t('Retry')} onPress={() => void sched.refetch()} />}
  </View>;
  const cap = readPolicy ? (policy.isError ? undefined : policy.data?.capacity)
    : selectedCapacity(pool.isError ? undefined : pool.data?.nodes, isRemotePeer ? activePeerId : null);
  const { enabled, description, title, pending, emergency } = sharingInfo(t, config, cap);
  const copy = toggleCopy(enabled, isRemotePeer ? activePeer?.displayName ?? t('Remote Server') : server.name, t);
  const bar = usage(cap);
  return <View style={ui.card}>
    {cap?.eligible && !pending && !emergency && <Text style={ui.good}>{t('Healthy')}</Text>}
    <Text accessibilityRole="header" style={ui.title}>{title}</Text>
    <Text style={ui.body}>{description}</Text>
    {bar && <>
      <View style={ui.bar}>
        <View style={[ui.local, { width: `${bar.apps}%` }]} />
        <View style={[ui.shared, { width: `${bar.shared}%` }]} />
      </View>
      <View style={ui.line}>
        <Text style={ui.hint}>{t('Your apps')} {bar.apps}%</Text>
        <Text style={ui.hint}>{t('Shared')} {bar.shared}%</Text>
        <Text style={ui.hint}>{t('Free')} {bar.free}%</Text>
      </View>
    </>}
    {allowed('compute:scheduler:manage') && (enabled || !emergency) && (
      revision !== undefined && revision === config.configRevision && !pending ? <View style={ui.item}>
        <Text style={ui.bold}>{copy.title}</Text><Text style={ui.body}>{copy.body}</Text>
        {copy.immediate && <Switch label={copy.immediate} value={reclaim} onValueChange={setReclaim} disabled={toggle.isPending} />}
        <Button label={copy.action} size="lg" variant={enabled ? 'danger' : 'primary'} loading={toggle.isPending}
          onPress={() => toggle.mutate({ resourceSharingEnabled: !enabled, drainAction: enabled && reclaim ? 'reclaim' : 'drain' },
            { onSuccess: () => confirm(undefined) })} />
        <Button label={t('Cancel')} variant="secondary" disabled={toggle.isPending} onPress={() => confirm(undefined)} />
      </View> : <Button label={copy.action} size="lg" variant={enabled ? 'danger' : 'primary'} disabled={pending || toggle.isPending}
        onPress={() => { setReclaim(false); confirm(config.configRevision); }} />
    )}
    {toggle.isError && <Text style={ui.warn}>{toggle.error.message}</Text>}
    {emergency ? <Button label={t('Review protection')} variant="secondary" onPress={() => open('protection')} />
      : !settings && <Button size="lg" label={t('Sharing settings')} variant="secondary" onPress={() => go('sharing')} />}
    <Text style={ui.hint}>{t('Limits leave room for your own apps when the server gets busy.')}</Text>
  </View>;
}
