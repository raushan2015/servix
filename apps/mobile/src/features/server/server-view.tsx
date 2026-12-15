// Author: RAUSHAN KUMAR CHAUDHARY
import type { HistoryWindow } from '@servix/types';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { ListRow } from '@/components/list-row';
import { OfflineBanner } from '@/components/offline-banner';
import { Section } from '@/components/section';
import { Skeleton } from '@/components/skeleton';
import { useMe } from '@/features/profile/api/queries';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { useCurrentServer } from '@/features/servers/server-context';
import { dateTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useRefreshMetrics } from './api/actions/use-refresh-metrics';
import { useServerActivity, useServerHistory, useServerOverview } from './api/queries';
import { DashboardLaunchpad } from './components/dashboard-launchpad';
import { HealthDisksCard } from './components/health-disks-card';
import { ResourceCards } from './components/resource-cards';
import { SystemSummaryCard } from './components/system-summary-card';
import { TimeSeriesSvg } from './components/time-series-svg';

const WINDOWS: HistoryWindow[] = ['1h', '6h', '1d', '7d'];

export function ServerView({ serverId }: { serverId: string }) {
  const router = useRouter();
  const [window, setWindow] = useState<HistoryWindow>('1h');
  const { server, activePeer, isRemotePeer } = useCurrentServer();
  const meQuery = useMe(serverId);
  const overviewQuery = useServerOverview(serverId);
  const historyQuery = useServerHistory(serverId, window);
  const activityQuery = useServerActivity(serverId, 10);
  const refreshMutation = useRefreshMetrics(serverId);

  if (overviewQuery.isPending && !overviewQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="dashboard" />
        <View style={styles.content}>
          <Skeleton height={130} />
          <Skeleton height={120} />
          <Skeleton height={120} />
          <Skeleton height={180} />
        </View>
      </View>
    );
  }

  if (overviewQuery.isError && !overviewQuery.data) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="dashboard" />
        <View style={styles.content}>
          <ErrorState
            title={t('Could not load server dashboard')}
            message={overviewQuery.error instanceof Error ? overviewQuery.error.message : t('Request failed')}
            error={overviewQuery.error}
            onRetry={() => void overviewQuery.refetch()}
          />
        </View>
      </View>
    );
  }

  const overview = overviewQuery.data;
  if (!overview) {
    return (
      <View style={styles.screen}>
        <View style={styles.content}>
          <EmptyState title={t('No server data available')} />
        </View>
      </View>
    );
  }

  const pts = historyQuery.data?.points ?? [];
  const times = pts.map((p) => p.t);
  const cpuValues = pts.map((p) => p.cpu);
  const memValues = pts.map((p) => p.mem);

  return (
    <View style={styles.screen}>
      <AppHeader activeNav="dashboard" />
      <OfflineBanner lastUpdatedAt={overviewQuery.dataUpdatedAt} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            tintColor={colors.brand}
            refreshing={overviewQuery.isRefetching}
            onRefresh={() => {
              void overviewQuery.refetch();
              void historyQuery.refetch();
              void activityQuery.refetch();
            }}
          />
        }
      >
        <RemotePeerBanner />
        <DashboardLaunchpad
          serverId={serverId}
          serverName={activePeer?.displayName ?? server.name}
          userName={meQuery.data?.user?.name}
          overview={overview}
          onPressSystemStatus={() => router.push(`/${serverId}/systems` as never)}
        />

        <SystemSummaryCard
          overview={overview}
          refreshing={refreshMutation.isPending}
          lastUpdatedAt={overviewQuery.dataUpdatedAt}
          readOnly={isRemotePeer}
          onRefresh={() => {
            if (!isRemotePeer) refreshMutation.mutate();
          }}
        />

        <ResourceCards overview={overview} history={historyQuery.data} />

        <Section
          title={t('Resource Trends')}
          subtitle={t('CPU and Memory (%)')}
          action={
            <View style={styles.windowTabs}>
              {WINDOWS.map((w) => (
                <Pressable
                  key={w}
                  accessibilityRole="button"
                  onPress={() => setWindow(w)}
                  style={[styles.windowBtn, window === w && styles.windowBtnActive]}
                >
                  <Text style={[styles.windowBtnText, window === w && styles.windowBtnTextActive]}>
                    {w}
                  </Text>
                </Pressable>
              ))}
            </View>
          }
        >
          <Card>
            <TimeSeriesSvg
              times={times}
              window={window}
              max={100}
              yLabel={(v) => `${Math.round(v)}%`}
              label={t('Resource Trends')}
              series={[
                { key: 'cpu', color: colors.brand, values: cpuValues, area: true },
                { key: 'mem', color: colors.purple, values: memValues, area: false },
              ]}
            />
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.brand }]} />
                <Text style={styles.legendText}>{t('CPU')}</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.purple }]} />
                <Text style={styles.legendText}>{t('Memory')}</Text>
              </View>
            </View>
          </Card>
        </Section>

        <HealthDisksCard health={overview.health} disks={overview.disks} />

        <Section title={t('Recent Activity')}>
          <Card padded={false}>
            {!activityQuery.data || activityQuery.data.length === 0 ? (
              <View style={styles.emptyPad}>
                <Text style={styles.mutedText}>{t('No recent activity.')}</Text>
              </View>
            ) : (
              activityQuery.data.map((act, idx) => (
                <ListRow
                  key={act.id}
                  title={act.title}
                  subtitle={`${act.detail ? `${act.detail} · ` : ''}${dateTime(act.at)}`}
                  borderBottom={idx < activityQuery.data.length - 1}
                />
              ))
            )}
          </Card>
        </Section>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  windowTabs: {
    flexDirection: 'row',
    backgroundColor: colors.panel2,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 2,
    gap: 2,
  },
  windowBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 4,
  },
  windowBtnActive: {
    backgroundColor: colors.navActive,
  },
  windowBtnText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  windowBtnTextActive: {
    color: colors.white,
  },
  legendRow: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
  },
  legendText: {
    color: colors.ink2,
    fontSize: 12,
  },
  emptyPad: {
    padding: spacing.lg,
  },
  mutedText: {
    color: colors.muted,
    fontSize: 13,
  },
});
