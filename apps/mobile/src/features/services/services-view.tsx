// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useHostServices } from './api/queries';
import { useServiceAction } from './api/actions/use-service-action';
import { useSetServiceStartup } from './api/actions/use-set-service-startup';
import { ServiceRow } from './components/service-row';
import { ServiceDetailSheet } from './components/service-detail-sheet';
import { AppHeader } from '@/components/app-header';
import { TextField } from '@/components/text-field';
import { EmptyState } from '@/components/empty-state';
import { ErrorState } from '@/components/error-state';
import { Skeleton } from '@/components/skeleton';
import { StatusPill } from '@/components/status-pill';
import { useCurrentServer } from '@/features/servers/server-context';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { hasAreaAccess, hasPermission, useMe } from '@/features/profile/api/queries';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

type ServiceFilter = 'all' | 'running' | 'failed' | 'stopped';

export function ServicesView() {
  const { serverId, activePeer, isRemotePeer, hasScope } = useCurrentServer();
  const meQuery = useMe(serverId);
  const canOpenSettings = !meQuery.data || hasAreaAccess(meQuery.data, 'settings');
  const canManage =
    hasPermission(meQuery.data, 'server:manage') && (!isRemotePeer || hasScope('services:manage'));
  const canViewDetail =
    !isRemotePeer || (Boolean(activePeer?.supportsRemoteAdmin) && hasScope('services:read'));

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ServiceFilter>('all');
  const [selectedService, setSelectedService] = useState<string | null>(null);

  const servicesQuery = useHostServices(serverId);
  const serviceAction = useServiceAction(serverId);
  const startupAction = useSetServiceStartup(serverId);

  const overview = servicesQuery.data;

  const filteredServices = useMemo(() => {
    const list = overview?.services ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((s) => {
      if (filter === 'running' && s.state !== 'running') return false;
      if (filter === 'failed' && s.state !== 'failed') return false;
      if (filter === 'stopped' && s.state !== 'stopped' && s.state !== 'exited') return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.unit.toLowerCase().includes(q)
      );
    });
  }, [overview?.services, filter, search]);

  if (!canOpenSettings) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="services" />
        <View style={styles.centered}>
          <EmptyState
            title={t('Access restricted')}
            description={t('Your account does not have permission to view Server Settings.')}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <AppHeader activeNav="services" />
      <FlatList
        data={filteredServices}
        keyExtractor={(item) => item.name}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={servicesQuery.isRefetching}
            onRefresh={() => void servicesQuery.refetch()}
            tintColor={colors.brand}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <RemotePeerBanner />
            <View style={styles.titleRow}>
              <View>
                <Text style={styles.title}>{t('System Services')}</Text>
                <Text style={styles.subtitle}>
                  {overview?.init ? `${t('Init system')}: ${overview.init}` : t('Host service manager')}
                </Text>
              </View>
              {overview?.systemState ? (
                <StatusPill
                  label={t(overview.systemState)}
                  tone={overview.systemState === 'running' ? 'success' : 'warning'}
                />
              ) : null}
            </View>

            {overview?.health && overview.health.length > 0 ? (
              <View style={styles.healthRow}>
                {overview.health.map((h) => (
                  <View key={h.name} style={styles.healthChip}>
                    <View
                      style={[
                        styles.healthDot,
                        {
                          backgroundColor:
                            h.state === 'running'
                              ? colors.green
                              : h.state === 'failed'
                                ? colors.red
                                : colors.muted,
                        },
                      ]}
                    />
                    <Text style={styles.healthLabel}>{h.label}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            <TextField
              value={search}
              onChangeText={setSearch}
              placeholder={t('Filter services by name or description...')}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={styles.filterRow}>
              {(['all', 'running', 'failed', 'stopped'] as const).map((item) => {
                const active = filter === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => setFilter(item)}
                    style={[styles.filterPill, active && styles.filterPillActive]}
                  >
                    <Text style={[styles.filterText, active && styles.filterTextActive]}>
                      {item === 'all'
                        ? t('All')
                        : item === 'running'
                          ? t('Running')
                          : item === 'failed'
                            ? t('Failed')
                            : t('Stopped')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <ServiceRow
            service={item}
            canManage={canManage}
            busy={serviceAction.isPending || startupAction.isPending}
            onPress={() => {
              if (canViewDetail) setSelectedService(item.name);
            }}
            onAction={(action) => {
              if (canManage) serviceAction.mutate({ name: item.name, action });
            }}
            onToggleStartup={(enabled) => {
              if (canManage) {
                startupAction.mutate({
                  name: item.name,
                  action: enabled ? 'enable' : 'disable',
                });
              }
            }}
          />
        )}
        ListEmptyComponent={
          servicesQuery.isLoading ? (
            <View style={styles.skeletonWrap}>
              <Skeleton height={92} />
              <Skeleton height={92} />
              <Skeleton height={92} />
            </View>
          ) : servicesQuery.isError ? (
            <ErrorState
              title={t('Could not load services')}
              message={servicesQuery.error instanceof Error ? servicesQuery.error.message : t('Request failed')}
              onRetry={() => void servicesQuery.refetch()}
            />
          ) : (
            <EmptyState
              title={t('No matching services')}
              description={t('No system services match your current filter.')}
            />
          )
        }
      />

      <ServiceDetailSheet
        serverId={serverId}
        serviceName={selectedService}
        onClose={() => setSelectedService(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  centered: {
    flex: 1,
    backgroundColor: colors.app,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: 36,
  },
  headerBlock: {
    gap: spacing.md,
    marginBottom: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 22,
  },
  subtitle: {
    color: colors.ink2,
    fontSize: 13,
  },
  healthRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  healthChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
  },
  healthDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  healthLabel: {
    color: colors.ink,
    fontWeight: '500',
    fontSize: 12,
  },
  filterRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  filterPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel,
  },
  filterPillActive: {
    backgroundColor: colors.navActive,
    borderColor: colors.brand,
  },
  filterText: {
    color: colors.muted,
    fontWeight: '500',
    fontSize: 12,
  },
  filterTextActive: {
    color: colors.white,
    fontWeight: '600',
  },
  skeletonWrap: {
    gap: spacing.sm,
  },
});
