// Author: RAUSHAN KUMAR CHAUDHARY
import type { DiagnosticsOverview, HostDisk } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { StatusPill } from '@/components/status-pill';
import { useServerOverview } from '@/features/server/api/queries';
import { bytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

function formatDiskKind(kind: HostDisk['kind'] | undefined, fallback: string): string {
  switch (kind) {
    case 'nvme':
      return 'NVMe';
    case 'ssd':
      return 'SSD';
    case 'usb':
      return 'USB';
    case 'hdd':
      return 'HDD';
    default:
      return fallback;
  }
}

export function DiagnosticsSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('system:config');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);

  const overviewQuery = useServerOverview(serverId);
  const diagQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'diagnostics'],
    queryFn: () => api<DiagnosticsOverview>('/server/diagnostics'),
    enabled: Boolean(serverId && canRead),
  });

  const runAll = useMutation({
    mutationFn: () =>
      api('/server/diagnostics/run-all', {
        method: 'POST',
        body: '{}',
        remoteActionLabel: 'Run system diagnostics check',
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('Full diagnostic check completed.') });
      void invalidate(['server', scopeId, 'settings', 'diagnostics']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Diagnostics check failed.'),
      }),
  });

  const data = diagQuery.data;
  const overviewDisks = overviewQuery.data?.disks ?? [];
  const rootDisk = overviewDisks.find((d) => d.mountPoint === '/');
  const rootFilesystemDisplay =
    rootDisk && rootDisk.used != null && rootDisk.capacity != null && rootDisk.capacity > 0
      ? t('{used} / {total} ({pct}%) · Filesystem', {
          used: bytes(rootDisk.used),
          total: bytes(rootDisk.capacity),
          pct: Math.round((rootDisk.used / rootDisk.capacity) * 100),
        })
      : (data?.systemInfo.rootFilesystem ?? '—');

  return (
    <SettingsSectionShell
      loading={diagQuery.isPending && !data}
      error={diagQuery.isError && !data ? diagQuery.error : null}
      onRetry={() => void diagQuery.refetch()}
      refreshing={diagQuery.isRefetching}
      onRefresh={() => void diagQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {data ? (
        <>
          <StatMiniGrid
            items={[
              {
                label: t('System Health'),
                value: data.systemHealth.status,
                tone: data.systemHealth.status === 'Healthy' ? 'ok' : 'warn',
              },
              {
                label: t('Hardware'),
                value: data.hardwareStatus.status,
                tone: data.hardwareStatus.status === 'Healthy' ? 'ok' : 'warn',
              },
              {
                label: t('Services'),
                value: `${data.serviceStatus.running}/${data.serviceStatus.total}`,
                tone: data.serviceStatus.status === 'Healthy' ? 'ok' : 'warn',
              },
            ]}
          />

          <Card style={sectionStyles.cardPad}>
            <Text style={sectionStyles.sectionTitle}>{t('Run System Diagnostics')}</Text>
            <Text style={sectionStyles.mutedText}>
              {data.systemHealth.message} · {data.lastDiagnostic.result}
            </Text>
            {canManage ? (
              <View style={sectionStyles.rowActions}>
                <Button
                  label={t('Run All Checks')}
                  size="sm"
                  loading={runAll.isPending}
                  onPress={() => runAll.mutate()}
                />
              </View>
            ) : null}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Storage Health')}</Text>
            </View>
            {data.storageHealth.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No storage health data available.')}</Text>
              </View>
            ) : (
              data.storageHealth.map((disk, idx) => {
                const matched = overviewDisks.find(
                  (d) => d.name === disk.device || `/dev/${d.name}` === disk.device,
                );
                const diskType = formatDiskKind(matched?.kind, disk.type);
                return (
                  <ListRow
                    key={disk.device}
                    title={`${disk.device} (${diskType})`}
                    subtitle={`${disk.status} · ${disk.temp}`}
                    trailing={
                      <StatusPill
                        label={disk.health === 'Unknown' ? t('SMART Unavailable') : disk.health}
                        tone={
                          disk.health === 'Good'
                            ? 'success'
                            : disk.health === 'Warning'
                              ? 'warning'
                              : disk.health === 'Critical'
                                ? 'danger'
                                : 'neutral'
                        }
                      />
                    }
                    borderBottom={idx < data.storageHealth.length - 1}
                  />
                );
              })
            )}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Diagnostic Snapshot')}</Text>
            </View>
            <ListRow title={t('CPU')} subtitle={data.systemInfo.cpu} borderBottom />
            <ListRow title={t('Memory')} subtitle={data.systemInfo.memory} borderBottom />
            <ListRow title={t('Load Average')} subtitle={data.systemInfo.loadAverage} borderBottom />
            <ListRow title={t('Root Filesystem')} subtitle={rootFilesystemDisplay} borderBottom />
            <ListRow title={t('Docker')} subtitle={data.systemInfo.dockerVersion} borderBottom />
            <ListRow title={t('Virtualization')} subtitle={data.systemInfo.virtualization} />
          </Card>
        </>
      ) : null}
    </SettingsSectionShell>
  );
}
