// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { t } from '@/lib/i18n';
import { useMobileUpdateComputePolicy } from '../api/actions';
import { useMobileComputeGrants, useMobileComputePolicy } from '../api/queries';
import { PeerAccess } from './peer-access';
import { usePolicyField } from '../use-policy-field';
import { type AdminPage, acceptsContainers, containerAccess, currentLevel, levelNames, limitSummary, limits, type Level } from './model';
import { Options } from './options';
import { ui } from './styles';
import { useComputeAccess } from './use-compute-access';

export function SharingLimits({ open }: { open: (id: AdminPage) => void }) {
  const { serverId, allowed, me } = useComputeAccess();
  const read = allowed('compute:policy:read');
  const query = useMobileComputePolicy(serverId, read);
  const grants = useMobileComputeGrants(serverId, read);
  const save = useMobileUpdateComputePolicy(serverId);
  const [draft, select] = usePolicyField<Level | undefined>(String(query.data?.policy.policyRevision), undefined);
  if (!read || query.isError || !query.data) return <Text style={ui.body}>{!read ? t('Only an administrator can change sharing limits.') : query.isPending ? t('Loading…') : t('Sharing limits are unavailable.')}</Text>;
  const { policy, capacity } = query.data;
  const current = currentLevel(policy, capacity);
  const level = draft ?? current;
  const { valid, note, rows, reserve } = limitSummary(t, policy, capacity, level);
  const edit = allowed('compute:policy:manage');
  const manageMoves = edit && !!me?.permissions.includes('server:manage') && allowed('compute:migrations:manage');
  const peers = grants.data?.filter(g => g.enabled && !g.revokedAt);
  return <>
    <View style={ui.card}>
      <Text style={ui.heading}>{t('How much to share')}</Text>
      <Text style={ui.body}>{t('Choose a limit for work from other servers. Sharing must also be on.')}</Text>
      <Options labels={levelNames(t)} value={level} choose={select} disabled={!edit || save.isPending} />
      {!level && <Text style={ui.body}>{t('Custom limits')}</Text>}
      <Text style={ui.body}>{note}</Text>
      {rows.map(([name, value]) => <View key={name} style={ui.line}>
        <Text style={ui.body}>{name}</Text><Text style={ui.bold}>{value}</Text>
      </View>)}
      {!valid && <Text style={ui.warn}>{t('Check server health before raising limits.')}</Text>}
      {edit && <Button label={t('Save changes')} size="lg" disabled={!valid || !draft || draft === current}
        loading={save.isPending} onPress={() => draft && save.mutate(limits(draft, capacity))} />}
      {save.isSuccess && !draft && <Text style={ui.body}>{save.data.enabled && !save.data.enforcementStatus.verified
        ? t('Saved. The server has not verified the limits yet.') : t('Saved')}</Text>}
      {save.isError && <Text style={ui.warn}>{save.error.message}</Text>}
    </View>
    <View style={ui.card}>
      <Text style={ui.heading}>{t('Keep my server safe')}</Text><Text style={ui.body}>{reserve}</Text>
      {!!policy.criticalServices.length && <Text style={ui.body}>{t('Protected apps')} · {policy.criticalServices.join(', ')}</Text>}
      {policy.mode === 'scheduled' && <Text style={ui.body}>{t('Sharing follows your schedule.')} · {policy.scheduleTimezone}</Text>}
      {manageMoves && <>
        <Button label={acceptsContainers(policy) ? t('Stop receiving Docker apps') : t('Receive Docker apps')}
          variant="secondary" disabled={save.isPending} onPress={() => save.mutate(containerAccess(policy))} />
        <Text style={ui.hint}>{t('Enables Docker for shared work. Choose which trusted servers can move apps here. Moved apps stay here when sharing stops.')}</Text>
      </>}
      <Text style={ui.heading}>{t('Who can use my server')}</Text>
      {peers?.length && !grants.isError ? peers.map(g => <PeerAccess key={g.id} grant={g} edit={edit} manageMoves={manageMoves && acceptsContainers(policy)} />)
        : <Text style={ui.body}>{grants.isError ? t('Access list unavailable') : !peers ? t('Loading…') : t('No servers have access yet.')}</Text>}
      <Button label={t('Advanced settings')} variant="secondary" onPress={() => open('policies')} />
    </View>
  </>;
}
