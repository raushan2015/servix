// Author: RAUSHAN KUMAR CHAUDHARY
import type { UpsOverviewData } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { StatusPill } from '@/components/status-pill';
import { t } from '@/lib/i18n';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

export function UpsSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('system:config');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);

  const upsQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'ups'],
    queryFn: () => api<UpsOverviewData>('/server/ups'),
    enabled: Boolean(serverId && canRead),
  });

  const discoverMutation = useMutation({
    mutationFn: () =>
      api('/server/ups/discover', {
        remoteActionLabel: 'Discover UPS hardware devices',
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('UPS device discovery completed.') });
      void invalidate(['server', scopeId, 'settings', 'ups']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Discovery failed.'),
      }),
  });

  const data = upsQuery.data;

  return (
    <SettingsSectionShell
      loading={upsQuery.isPending && !data}
      error={upsQuery.isError && !data ? upsQuery.error : null}
      onRetry={() => void upsQuery.refetch()}
      refreshing={upsQuery.isRefetching}
      onRefresh={() => void upsQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {data ? (
        <>
          <StatMiniGrid
            items={[
              {
                label: t('NUT Service'),
                value: data.summary.serviceStatus,
                tone: data.summary.serviceStatus === 'Running' ? 'ok' : 'warn',
              },
              { label: t('Devices'), value: String(data.summary.totalDevices) },
              {
                label: t('Load'),
                value:
                  data.summary.totalLoadPercent != null
                    ? `${data.summary.totalLoadPercent}%`
                    : '—',
              },
            ]}
          />

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('UPS Devices')}</Text>
              {canManage ? (
                <Button
                  label={t('Discover')}
                  size="sm"
                  variant="secondary"
                  loading={discoverMutation.isPending}
                  onPress={() => discoverMutation.mutate()}
                />
              ) : null}
            </View>
            {data.devices.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>
                  {t('No UPS devices connected to this server.')}
                </Text>
              </View>
            ) : (
              data.devices.map((dev, idx) => (
                <ListRow
                  key={dev.id}
                  title={dev.name}
                  subtitle={`${dev.manufacturer} ${dev.model} · ${t('Battery')} ${dev.batteryPercent ?? '—'}% · ${t('Load')} ${dev.loadPercent ?? '—'}%`}
                  trailing={
                    <StatusPill
                      label={dev.status}
                      tone={dev.status === 'Online' ? 'success' : 'warning'}
                    />
                  }
                  borderBottom={idx < data.devices.length - 1}
                />
              ))
            )}
          </Card>
        </>
      ) : null}
    </SettingsSectionShell>
  );
}
