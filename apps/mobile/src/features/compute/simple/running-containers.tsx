// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeNodeSummary } from '@servix/types';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { useContainers } from '@/features/server-docker/api/queries';
import { t } from '@/lib/i18n';
import { colors } from '@/lib/theme';
import { type AdminPage, containerMoveNotice } from './model';
import { MoveApp } from './move-app';
import { ui } from './styles';

export function RunningContainers({ serverId, open, peers, revision, canMove, enabled }: {
  serverId: string; open: (id: AdminPage) => void; peers: ComputeNodeSummary[];
  revision?: number; canMove: boolean; enabled: boolean;
}) {
  const containers = useContainers(serverId);
  const [selected, select] = useState('');
  const running = containers.data?.filter(c => c.state === 'running');
  return <View style={ui.card}>
    <View style={ui.line}>
      <Text accessibilityRole="header" style={[ui.heading, { flexShrink: 1 }]}>{t('Running Docker containers')}</Text>
      {!containers.isError && running && <Text style={ui.good}>{running.length}</Text>}
    </View>
    {containers.isError ? <>
      <Text style={ui.warn}>{t('Could not load containers')}</Text>
      <Button label={t('Retry')} variant="secondary" onPress={() => void containers.refetch()} />
    </> : !running ? <Text style={ui.body}>{t('Loading…')}</Text> :
      !running.length ? <Text style={ui.body}>{t('No Docker containers are running.')}</Text> :
      running.map(c => {
        const expanded = canMove && selected === c.id;
        const Arrow = expanded ? ChevronUp : ChevronDown;
        const name = <><Text style={ui.good}>●</Text><Text style={[ui.bold, { flex: 1 }]}>{c.name}</Text></>;
        return <View key={c.id} style={ui.item}>
          {canMove ? <Pressable accessibilityRole="button" accessibilityLabel={c.name} accessibilityState={{ expanded }}
            style={[ui.line, { minHeight: 44 }]} onPress={() => select(expanded ? '' : c.id)}>
            {name}<Arrow size={20} color={colors.ink2} />
          </Pressable> : <View style={ui.line}>{name}</View>}
          {expanded && (enabled && revision != null ?
            <MoveApp key={revision} targetId={c.id} containerName={c.name} peers={peers} revision={revision} /> :
            <View style={ui.stack}>
              <Text style={ui.heading}>{t('Move {name}', { name: c.name })}</Text>
              <Text style={ui.body}>{containerMoveNotice(t)}</Text>
              <Button label={t('Enable sharing and app moves in settings to move this container.')} variant="secondary" onPress={() => open('scheduler')} />
            </View>)}
        </View>;
      })}
  </View>;
}
