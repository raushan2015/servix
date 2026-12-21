// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeRegisteredServiceView } from '@servix/types';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { useCurrentServer } from '@/features/servers/server-context';
import { t } from '@/lib/i18n';
import { useMobileScaleComputeService } from '../api/actions';
import { ui } from './styles';

export function AppCopies({ app, remote, max }: { app: ComputeRegisteredServiceView; remote: number; max: number }) {
  const [count, setCount] = useState(remote);
  const { serverId } = useCurrentServer();
  const scale = useMobileScaleComputeService(serverId);
  return <View style={ui.item}>
    <Text style={ui.bold}>{t('Copies on other servers')}</Text>
    <View style={ui.line}>
      <Button label={t('Fewer copies')} variant="secondary" disabled={!count || scale.isPending} onPress={() => setCount(count - 1)} />
      <Text style={ui.bold}>{count}</Text>
      <Button label={t('More copies')} variant="secondary" disabled={count >= max || scale.isPending} onPress={() => setCount(count + 1)} />
    </View>
    <Button size="lg" label={t('Apply changes')} disabled={count === remote || count > max} loading={scale.isPending}
      onPress={() => scale.mutate({ id: app.id, input: { desiredRemoteReplicas: count, drainAction: 'drain' } })} />
    {scale.isError && <Text style={ui.warn}>{scale.error.message}</Text>}
    {scale.isSuccess && <Text style={ui.body}>{t('Request sent. Check the number of healthy copies.')}</Text>}
  </View>;
}
