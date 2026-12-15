// Author: RAUSHAN KUMAR CHAUDHARY
import type { AdvancedOverview } from '@servix/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { StatusPill } from '@/components/status-pill';
import { bytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  FilterPills,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

export function AdvancedSection({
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

  const advQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'advanced'],
    queryFn: () => api<AdvancedOverview>('/server/settings/advanced'),
    enabled: Boolean(serverId && canRead),
  });

  const dropCache = useMutation({
    mutationFn: () =>
      api<{ ok: true; freedBytes: number }>('/server/settings/advanced/cache/clear', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'page-cache',
        remoteActionLabel: 'Drop Linux page cache',
      }),
    onSuccess: (res) => {
      setFeedback({
        tone: 'ok',
        text: t('Dropped page cache (freed {size}).', { size: bytes(res.freedBytes ?? 0) }),
      });
      void qc.invalidateQueries({ queryKey: ['server', scopeId, 'settings', 'advanced'] });
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not clear page cache.'),
      }),
  });

  const setThp = useMutation({
    mutationFn: (mode: string) =>
      api('/server/settings/advanced/thp', {
        method: 'POST',
        body: JSON.stringify({ mode }),
        requiresStepUp: true,
        targetResource: mode,
        remoteActionLabel: `Set Transparent Huge Pages to ${mode}`,
      }),
    onSuccess: async (_res, mode) => {
      qc.setQueryData<AdvancedOverview | undefined>(
        ['server', scopeId, 'settings', 'advanced'],
        (prev) => (prev && prev.thp ? { ...prev, thp: { ...prev.thp, value: mode } } : prev),
      );
      setFeedback({ tone: 'ok', text: t('Transparent Huge Pages set to {mode}.', { mode }) });
      await qc.invalidateQueries({ queryKey: ['server', scopeId, 'settings', 'advanced'] });
      await qc.refetchQueries({ queryKey: ['server', scopeId, 'settings', 'advanced'], type: 'active' });
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not update THP mode.'),
      }),
  });

  const data = advQuery.data;

  return (
    <SettingsSectionShell
      loading={advQuery.isPending && !data}
      error={advQuery.isError && !data ? advQuery.error : null}
      onRetry={() => void advQuery.refetch()}
      refreshing={advQuery.isRefetching}
      onRefresh={() => void advQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {data ? (
        <>
          {data.memory ? (
            <StatMiniGrid
              items={[
                { label: t('Total RAM'), value: bytes(data.memory.totalBytes) },
                { label: t('Page Cache'), value: bytes(data.memory.cachedBytes) },
                { label: t('Swap Used'), value: bytes(data.memory.swapUsedBytes) },
              ]}
            />
          ) : null}

          {canManage ? (
            <Card style={sectionStyles.cardPad}>
              <Text style={sectionStyles.sectionTitle}>{t('Memory & Cache')}</Text>
              <View style={sectionStyles.rowActions}>
                <Button
                  label={t('Drop Page Cache')}
                  size="sm"
                  variant="secondary"
                  loading={dropCache.isPending}
                  onPress={() => dropCache.mutate()}
                />
              </View>
            </Card>
          ) : null}

          {data.thp ? (
            <Card style={sectionStyles.cardPad}>
              <Text style={sectionStyles.sectionTitle}>{t('Transparent Huge Pages')}</Text>
              <FilterPills<string>
                value={data.thp.value}
                onChange={(mode) => {
                  if (canManage) setThp.mutate(mode);
                }}
                options={data.thp.options.map((opt) => ({ key: opt, label: opt }))}
              />
            </Card>
          ) : null}

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>
                {t('Kernel Parameters (sysctl)')}
              </Text>
              <StatusPill label={String(data.params.length)} tone="neutral" />
            </View>
            {data.params.slice(0, 40).map((param, idx) => (
              <ListRow
                key={param.key}
                title={param.key}
                subtitle={param.value}
                trailing={
                  param.persisted ? <StatusPill label={t('Saved')} tone="success" /> : undefined
                }
                borderBottom={idx < Math.min(data.params.length, 40) - 1}
              />
            ))}
          </Card>
        </>
      ) : null}
    </SettingsSectionShell>
  );
}
