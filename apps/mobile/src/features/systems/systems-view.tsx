// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Activity, RotateCw, ShieldCheck } from 'lucide-react-native';
import type { HealthCheckResult, ServiceState, SystemEventItem } from '@servix/types';
import {
  useSystemEvents,
  useSystemsOverview,
  useSystemsServices,
} from './api/queries';
import { useHealthCheck } from './api/actions/use-health-check';
import { useRestartService } from './api/actions/use-restart-service';
import { AppHeader } from '@/components/app-header';
import { Card } from '@/components/card';
import { Section } from '@/components/section';
import { StatusPill, type StatusTone } from '@/components/status-pill';
import { Button } from '@/components/button';
import { Sheet } from '@/components/sheet';
import { ErrorState } from '@/components/error-state';
import { Skeleton } from '@/components/skeleton';
import { useCurrentServer } from '@/features/servers/server-context';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { dateTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

function serviceStatusTone(status: ServiceState): StatusTone {
  switch (status) {
    case 'online':
      return 'success';
    case 'warning':
      return 'warning';
    case 'offline':
      return 'danger';
  }
}

function eventSeverityTone(severity: SystemEventItem['severity']): StatusTone {
  switch (severity) {
    case 'success':
      return 'success';
    case 'warning':
      return 'warning';
    case 'critical':
      return 'danger';
    default:
      return 'info';
  }
}

export function SystemsView() {
  const { server, serverId, activePeer, isRemotePeer } = useCurrentServer();
  const meQuery = useMe(serverId);
  const canOperate = !isRemotePeer && hasPermission(meQuery.data, 'systems:operate');
  const canRestart = !isRemotePeer && hasPermission(meQuery.data, 'server:manage');

  const overviewQuery = useSystemsOverview(serverId);
  const servicesQuery = useSystemsServices(serverId);
  const eventsQuery = useSystemEvents(serverId, 15);

  const healthCheck = useHealthCheck(serverId);
  const restartService = useRestartService(serverId);

  const [lastHealthResult, setLastHealthResult] = useState<HealthCheckResult | null>(null);

  const overview = overviewQuery.data;
  const services = servicesQuery.data ?? [];
  const events = eventsQuery.data ?? [];

  const handleRefresh = () => {
    void overviewQuery.refetch();
    void servicesQuery.refetch();
    void eventsQuery.refetch();
  };

  if (overviewQuery.isError && !overview) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="monitoring" title={t('Monitoring')} subtitle={activePeer?.displayName ?? server.name} />
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <ErrorState
            title={t('Could not load Systems')}
            message={overviewQuery.error instanceof Error ? overviewQuery.error.message : t('Request failed')}
            onRetry={handleRefresh}
          />
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <AppHeader activeNav="monitoring" title={t('Monitoring')} subtitle={server.name} />
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={overviewQuery.isRefetching || servicesQuery.isRefetching}
            onRefresh={handleRefresh}
            tintColor={colors.brand}
          />
        }
      >
      <RemotePeerBanner />
      <View style={styles.header}>
        <Text style={styles.title}>{t('Systems')}</Text>
        <Text style={styles.subtitle}>{t('Servix services, health checks, and platform events')}</Text>
      </View>

      {overview ? (
        <View style={styles.kpiGrid}>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>{t('Health')}</Text>
            <Text style={styles.kpiValue}>{`${overview.health.pct.toFixed(0)}%`}</Text>
            <Text style={styles.kpiMeta}>
              {overview.health.operational ? t('All systems operational') : t('Degraded')}
            </Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>{t('Services')}</Text>
            <Text style={styles.kpiValue}>
              {overview.services.online} / {overview.services.total}
            </Text>
            <Text style={styles.kpiMeta}>
              {overview.services.warning > 0
                ? `${overview.services.warning} ${t('warning')}`
                : t('Online')}
            </Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>{t('Alerts')}</Text>
            <Text style={styles.kpiValue}>{overview.alerts.total}</Text>
            <Text style={styles.kpiMeta}>
              {overview.alerts.critical} {t('critical')} · {overview.alerts.warning} {t('warning')}
            </Text>
          </Card>
          <Card style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>{t('Uptime')}</Text>
            <Text style={styles.kpiValue}>{`${overview.uptime.pct.toFixed(2)}%`}</Text>
            <Text style={styles.kpiMeta}>
              {overview.uptime.since ? dateTime(overview.uptime.since) : '—'}
            </Text>
          </Card>
        </View>
      ) : (
        <Skeleton height={160} />
      )}

      <Section title={t('Servix Services')}>
        <View style={styles.servicesList}>
          {services.map((svc) => (
            <Card key={svc.id} style={styles.serviceCard}>
              <View style={styles.serviceHeader}>
                <View style={styles.serviceTitleWrap}>
                  <Text style={styles.serviceName}>{svc.name}</Text>
                  <Text style={styles.serviceSub}>
                    {svc.type}
                    {svc.version ? ` · ${svc.version}` : ''}
                  </Text>
                </View>
                <StatusPill label={t(svc.status)} tone={serviceStatusTone(svc.status)} />
              </View>

              {svc.description ? <Text style={styles.serviceDesc}>{svc.description}</Text> : null}

              <View style={styles.serviceMetrics}>
                <Text style={styles.metricItem}>
                  {t('CPU')}: {svc.cpuPct !== null ? `${svc.cpuPct.toFixed(1)}%` : '—'}
                </Text>
                <Text style={styles.metricItem}>
                  {t('Memory')}: {svc.memoryMb !== null ? `${svc.memoryMb.toFixed(0)} MB` : '—'}
                </Text>
                {svc.endpoint ? (
                  <Text style={styles.metricItem} numberOfLines={1}>
                    {svc.endpoint}
                  </Text>
                ) : null}
              </View>

              {(canOperate || (canRestart && svc.restartable)) ? (
                <View style={styles.serviceActions}>
                  {canOperate ? (
                    <Button
                      label={t('Health Check')}
                      size="sm"
                      variant="secondary"
                      loading={healthCheck.isPending && healthCheck.variables === svc.key}
                      icon={<ShieldCheck size={14} color={colors.ink} />}
                      onPress={() => {
                        void healthCheck
                          .mutateAsync(svc.key)
                          .then((res) => {
                            setLastHealthResult(res);
                          })
                          .catch(() => {});
                      }}
                    />
                  ) : null}
                  {canRestart && svc.restartable ? (
                    <Button
                      label={t('Restart')}
                      size="sm"
                      variant="secondary"
                      loading={restartService.isPending && restartService.variables === svc.key}
                      icon={<RotateCw size={14} color={colors.ink} />}
                      onPress={() => restartService.mutate(svc.key)}
                    />
                  ) : null}
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      </Section>

      <Section title={t('Recent Events')}>
        <Card style={styles.eventsCard}>
          {events.length === 0 ? (
            <View style={styles.emptyEvents}>
              <Activity size={20} color={colors.muted} />
              <Text style={styles.emptyEventsText}>{t('No system events recorded yet.')}</Text>
            </View>
          ) : (
            events.map((evt, idx) => (
              <View
                key={evt.id}
                style={[styles.eventRow, idx < events.length - 1 && styles.eventBorder]}
              >
                <View style={styles.eventMain}>
                  <View style={styles.eventTop}>
                    <StatusPill label={t(evt.severity)} tone={eventSeverityTone(evt.severity)} />
                    <Text style={styles.eventTime}>{dateTime(evt.createdAt)}</Text>
                  </View>
                  <Text style={styles.eventTitle}>{evt.title}</Text>
                  {evt.detail ? <Text style={styles.eventDetail}>{evt.detail}</Text> : null}
                </View>
              </View>
            ))
          )}
        </Card>
      </Section>

      <Sheet
        visible={Boolean(lastHealthResult)}
        onClose={() => setLastHealthResult(null)}
        title={t('Health Check Result')}
        subtitle={lastHealthResult?.service}
      >
        {lastHealthResult ? (
          <View style={styles.healthSheetList}>
            {lastHealthResult.checks.map((c) => (
              <View key={c.name} style={styles.healthCheckRow}>
                <View style={styles.healthCheckLeft}>
                  <StatusPill
                    label={c.ok ? t('OK') : t('Failed')}
                    tone={c.ok ? 'success' : 'danger'}
                  />
                  <View style={styles.healthCheckText}>
                    <Text style={styles.healthCheckName}>{c.name}</Text>
                    {c.detail ? <Text style={styles.healthCheckDetail}>{c.detail}</Text> : null}
                  </View>
                </View>
                <Text style={styles.healthCheckMs}>{c.ms} ms</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Sheet>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: 36,
  },
  header: {
    gap: 2,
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
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    gap: 4,
  },
  kpiLabel: {
    color: colors.muted,
    fontWeight: '500',
    fontSize: 12,
  },
  kpiValue: {
    color: colors.white,
    fontFamily: 'monospace',
    fontWeight: '700',
    fontSize: 20,
  },
  kpiMeta: {
    color: colors.ink2,
    fontSize: 11,
  },
  servicesList: {
    gap: spacing.sm,
  },
  serviceCard: {
    gap: spacing.sm,
  },
  serviceHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  serviceTitleWrap: {
    flex: 1,
    gap: 2,
  },
  serviceName: {
    color: colors.ink,
    fontWeight: '600',
    fontSize: 15,
  },
  serviceSub: {
    color: colors.muted,
    fontFamily: 'monospace',
    fontSize: 11,
  },
  serviceDesc: {
    color: colors.ink2,
    fontSize: 12,
    lineHeight: 17,
  },
  serviceMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metricItem: {
    color: colors.ink,
    fontFamily: 'monospace',
    fontSize: 11,
  },
  serviceActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: 4,
  },
  eventsCard: {
    paddingVertical: 6,
  },
  emptyEvents: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  emptyEventsText: {
    color: colors.muted,
    fontSize: 13,
  },
  eventRow: {
    paddingVertical: spacing.sm,
  },
  eventBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  eventMain: {
    gap: 4,
  },
  eventTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eventTime: {
    color: colors.muted,
    fontFamily: 'monospace',
    fontSize: 11,
  },
  eventTitle: {
    color: colors.ink,
    fontWeight: '500',
    fontSize: 13,
  },
  eventDetail: {
    color: colors.ink2,
    fontSize: 12,
  },
  healthSheetList: {
    gap: spacing.sm,
  },
  healthCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
    gap: spacing.sm,
  },
  healthCheckLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  healthCheckText: {
    flex: 1,
  },
  healthCheckName: {
    color: colors.ink,
    fontWeight: '500',
    fontSize: 13,
  },
  healthCheckDetail: {
    color: colors.muted,
    fontSize: 11,
  },
  healthCheckMs: {
    color: colors.muted,
    fontFamily: 'monospace',
    fontSize: 11,
  },
});
