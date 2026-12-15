// Author: RAUSHAN KUMAR CHAUDHARY
import type { AlertRule, MonitoringOverviewData } from '@servix/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  FilterPills,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

const METRIC_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'CPU', label: 'CPU' },
  { key: 'Memory', label: 'Memory' },
  { key: 'Disk', label: 'Disk' },
  { key: 'Load', label: 'Load' },
];

const CONDITION_OPTIONS: Array<{ key: string; label: string }> = [
  { key: '>', label: '>' },
  { key: '>=', label: '>=' },
  { key: '<', label: '<' },
];

export function MonitoringSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const { scopeId, api, can } = useMobileServerApi(serverId);
  const canRead = can('system:config');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AlertRule | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [ruleName, setRuleName] = useState('');
  const [metric, setMetric] = useState('CPU');
  const [condition, setCondition] = useState('>');
  const [threshold, setThreshold] = useState('85%');
  const [duration, setDuration] = useState('5m');
  const [active, setActive] = useState(true);

  const monQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'monitoring'],
    queryFn: () => api<MonitoringOverviewData>('/server/monitoring'),
    enabled: Boolean(serverId && canRead),
  });

  const testChannel = useMutation({
    mutationFn: (id: string) =>
      api('/server/monitoring/channels/test', {
        method: 'POST',
        body: JSON.stringify({ id }),
        targetResource: id,
        remoteActionLabel: 'Send test alert notification',
      }),
    onSuccess: () => setFeedback({ tone: 'ok', text: t('Test alert notification sent.') }),
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not send test alert.'),
      }),
  });

  const saveRule = useMutation({
    mutationFn: (rule: AlertRule) =>
      api('/server/monitoring/rules', {
        method: 'POST',
        body: JSON.stringify({ rule }),
        targetResource: rule.ruleName,
        remoteActionLabel: `Save alert rule ${rule.ruleName}`,
      }),
    onSuccess: async () => {
      setAddOpen(false);
      setRuleName('');
      setThreshold('85%');
      setDuration('5m');
      setFeedback({ tone: 'ok', text: t('Alert rule saved.') });
      await qc.invalidateQueries({ queryKey: ['server', scopeId, 'settings', 'monitoring'] });
      await monQuery.refetch();
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not save rule.'),
      }),
  });

  const deleteRule = useMutation({
    mutationFn: (id: string) =>
      api('/server/monitoring/rules/delete', {
        method: 'POST',
        body: JSON.stringify({ id }),
        requiresStepUp: true,
        targetResource: id,
        remoteActionLabel: 'Delete alert rule',
      }),
    onSuccess: async (_res, _id) => {
      const deletedName = pendingDelete?.ruleName;
      setPendingDelete(null);
      setFeedback({
        tone: 'ok',
        text: deletedName
          ? t('Alert rule "{name}" deleted.', { name: deletedName })
          : t('Alert rule deleted.'),
      });
      await qc.invalidateQueries({ queryKey: ['server', scopeId, 'settings', 'monitoring'] });
      await monQuery.refetch();
    },
    onError: (err) => {
      setPendingDelete(null);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not delete rule.'),
      });
    },
  });

  const handleSaveRule = () => {
    const trimmedName = ruleName.trim();
    const trimmedThreshold = threshold.trim();
    const trimmedDuration = duration.trim() || '5m';
    if (!trimmedName || !trimmedThreshold) return;
    saveRule.mutate({
      id: `rule-${Date.now()}`,
      ruleName: trimmedName,
      metric,
      condition,
      threshold: trimmedThreshold,
      duration: trimmedDuration,
      active,
    });
  };

  const data = monQuery.data;

  return (
    <SettingsSectionShell
      loading={monQuery.isPending && !data}
      error={monQuery.isError && !data ? monQuery.error : null}
      onRetry={() => void monQuery.refetch()}
      refreshing={monQuery.isRefetching}
      onRefresh={() => void monQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {data ? (
        <>
          <StatMiniGrid
            items={[
              { label: t('Health'), value: data.summary.health.value, tone: 'ok' },
              { label: 'CPU', value: data.summary.cpu.value },
              { label: t('Memory'), value: data.summary.memory.value },
              { label: t('Disk'), value: data.summary.disk.value },
              { label: t('Services'), value: data.summary.services.value },
              { label: t('Containers'), value: data.summary.containers.value },
            ]}
          />

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>
                {t('Alert Rules')} ({data.alertRules.length})
              </Text>
              {canManage ? (
                <Button
                  label={t('Add Rule')}
                  size="sm"
                  variant="secondary"
                  onPress={() => setAddOpen(true)}
                />
              ) : null}
            </View>
            {data.alertRules.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No alert rules configured.')}</Text>
              </View>
            ) : (
              data.alertRules.map((rule, idx) => (
                <ListRow
                  key={rule.id}
                  title={rule.ruleName}
                  subtitle={`${rule.metric} ${rule.condition} ${rule.threshold} (${rule.duration})`}
                  trailing={
                    <View style={sectionStyles.rowActions}>
                      <StatusPill
                        label={rule.active ? t('Active') : t('Off')}
                        tone={rule.active ? 'success' : 'neutral'}
                      />
                      {canManage ? (
                        <Button
                          label={t('Delete')}
                          size="sm"
                          variant="ghost"
                          onPress={() => setPendingDelete(rule)}
                        />
                      ) : null}
                    </View>
                  }
                  borderBottom={idx < data.alertRules.length - 1}
                />
              ))
            )}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Notification Channels')}</Text>
            </View>
            {data.notificationChannels.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No notification channels configured.')}</Text>
              </View>
            ) : (
              data.notificationChannels.map((ch, idx) => (
                <ListRow
                  key={ch.id}
                  title={ch.channel}
                  subtitle={ch.details || ch.status}
                  trailing={
                    canManage ? (
                      <Button
                        label={t('Test')}
                        size="sm"
                        variant="secondary"
                        onPress={() => testChannel.mutate(ch.id)}
                      />
                    ) : null
                  }
                  borderBottom={idx < data.notificationChannels.length - 1}
                />
              ))
            )}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Recent Alerts')}</Text>
            </View>
            {data.recentAlerts.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No recent alerts.')}</Text>
              </View>
            ) : (
              data.recentAlerts.slice(0, 15).map((alert, idx) => (
                <ListRow
                  key={alert.id}
                  title={alert.title}
                  subtitle={`${alert.description} · ${alert.time}`}
                  trailing={
                    <StatusPill
                      label={alert.severity}
                      tone={
                        alert.severity === 'Critical'
                          ? 'danger'
                          : alert.severity === 'Warning'
                            ? 'warning'
                            : 'success'
                      }
                    />
                  }
                  borderBottom={idx < Math.min(data.recentAlerts.length, 15) - 1}
                />
              ))
            )}
          </Card>
        </>
      ) : null}

      <ConfirmSheet
        visible={Boolean(pendingDelete)}
        title={t('Delete alert rule?')}
        message={t('Delete "{name}" ({metric} {condition} {threshold})? This rule will stop triggering alerts.', {
          name: pendingDelete?.ruleName ?? '',
          metric: pendingDelete?.metric ?? '',
          condition: pendingDelete?.condition ?? '',
          threshold: pendingDelete?.threshold ?? '',
        })}
        confirmLabel={t('Delete Rule')}
        danger
        loading={deleteRule.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteRule.mutate(pendingDelete.id);
        }}
      />

      <Sheet
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        title={t('Add Alert Rule')}
      >
        <View style={sectionStyles.sheetStack}>
          <TextField
            label={t('Rule Name')}
            placeholder={t('e.g. High CPU Usage')}
            value={ruleName}
            onChangeText={setRuleName}
          />
          <Text style={sectionStyles.mutedText}>{t('Metric')}</Text>
          <FilterPills value={metric} onChange={setMetric} options={METRIC_OPTIONS} />
          <Text style={sectionStyles.mutedText}>{t('Condition')}</Text>
          <FilterPills value={condition} onChange={setCondition} options={CONDITION_OPTIONS} />
          <TextField
            label={t('Threshold')}
            placeholder="85%"
            value={threshold}
            onChangeText={setThreshold}
            autoCapitalize="none"
          />
          <TextField
            label={t('Duration')}
            placeholder="5m"
            value={duration}
            onChangeText={setDuration}
            autoCapitalize="none"
          />
          <Switch label={t('Active')} value={active} onValueChange={setActive} />
          <Button
            label={t('Save Rule')}
            loading={saveRule.isPending}
            disabled={!ruleName.trim() || !threshold.trim()}
            onPress={handleSaveRule}
          />
        </View>
      </Sheet>
    </SettingsSectionShell>
  );
}
