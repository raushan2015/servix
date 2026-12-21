// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { House, Layers, Server, SlidersHorizontal, Zap } from 'lucide-react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { useCurrentServer } from '@/features/servers/server-context';
import { t } from '@/lib/i18n';
import { colors } from '@/lib/theme';
import { ComputeAdvanced } from './compute-advanced';
import { type AdminPage, type SimplePage, sections, shortcuts } from './simple/model';
import { useComputeAccess } from './simple/use-compute-access';
import { ui } from './simple/styles';
import { ServerList } from './simple/server-list';
import { SharingStatus } from './simple/sharing-status';
import { SharingLimits } from './simple/sharing-limits';
import { RecentTasks } from './simple/recent-tasks';
import { TaskPicker } from './simple/task-picker';
import { ComputeApps } from './simple/compute-apps';

const icons = { home: House, servers: Server, tasks: Zap, apps: Layers, sharing: SlidersHorizontal };

export function ComputeView() {
  const { server, activePeer, isRemotePeer, effectiveServerKey } = useCurrentServer();
  const { me, allowed } = useComputeAccess();
  const [page, go] = useState<SimplePage>('home');
  const [admin, open] = useState<AdminPage>();
  if (admin) return <ComputeAdvanced initial={admin} back={() => open(undefined)} />;
  const labels = sections(t);
  const actions = shortcuts(t, !!me?.permissions.includes('connect:request'), allowed('compute:services:manage'), allowed('compute:policy:manage'));
  const tabs = { home: labels.home, servers: t('Servers'), tasks: t('Tasks'), apps: labels.apps, sharing: t('Sharing') };
  return <View style={ui.screen}>
    <AppHeader activeNav="compute" title={t('Servix Compute')} showBack
      subtitle={isRemotePeer ? activePeer?.displayName ?? t('Remote Server') : server.name}
      onBack={page === 'home' ? undefined : () => go('home')} />
    <ScrollView key={page} contentContainerStyle={ui.content}>
      {page !== 'home' && <Text accessibilityRole="header" style={ui.title}>{labels[page]}</Text>}
      {(page === 'home' || page === 'sharing') && <SharingStatus settings={page === 'sharing'} go={go} open={open} />}
      {page === 'home' && <>
        <Text style={ui.heading}>{t('What do you want to do?')}</Text>
        <View style={ui.row}>
          {actions.map(({ id, title, hint }) => {
            const Icon = icons[id];
            return <Pressable key={id} accessibilityRole="button" onPress={() => go(id)} style={ui.tile}>
              <Icon color={colors.brand2} size={24} />
              <Text style={ui.bold}>{title}</Text>
              <Text style={ui.hint}>{hint}</Text>
            </Pressable>;
          })}
        </View>
        <RecentTasks compact />
        <ServerList compact />
      </>}
      {page === 'servers' && <ServerList />}
      {page === 'tasks' && <TaskPicker key={effectiveServerKey} open={open} />}
      {page === 'apps' && <ComputeApps open={open} />}
      {page === 'sharing' && <SharingLimits open={open} />}
      <Button size="lg" variant="secondary" label={t('Advanced')} onPress={() => open('overview')} />
    </ScrollView>
    <View style={ui.nav}>
      {(Object.keys(tabs) as SimplePage[]).map(id => {
        const Icon = icons[id];
        const color = page === id ? colors.brand2 : colors.ink2;
        return <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: id === page }}
          accessibilityLabel={labels[id]} style={ui.tab} onPress={() => go(id)}>
          <Icon size={20} color={color} />
          <Text style={[ui.tabLabel, { color }]}>{tabs[id]}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}
