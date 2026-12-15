// Author: RAUSHAN KUMAR CHAUDHARY
import type { BackupOverviewData, RaidOverview } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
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
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

export function BackupSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  const canRead = can('storage:read');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);

  const backupQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'backup'],
    queryFn: () => api<BackupOverviewData>('/server/backup'),
    enabled: Boolean(serverId && canRead),
  });
  const raidQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'backup', 'raid'],
    queryFn: () => api<RaidOverview>('/server/backup/raid'),
    enabled: Boolean(serverId && canRead),
  });

  const testBackup = useMutation({
    mutationFn: () =>
      api('/server/backup/test', {
        method: 'POST',
        body: '{}',
        remoteActionLabel: 'Run backup verification test',
      }),
    onSuccess: () => setFeedback({ tone: 'ok', text: t('Backup verification completed.') }),
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Backup test failed.'),
      }),
  });

  const data = backupQuery.data;
  const jobs = data?.scheduledJobs ?? [];
  const history = data?.recentBackups ?? [];
  const arrays = raidQuery.data?.arrays ?? [];

  return (
    <SettingsSectionShell
      loading={backupQuery.isPending && !data}
      error={backupQuery.isError && !data ? backupQuery.error : null}
      onRetry={() => void backupQuery.refetch()}
      refreshing={backupQuery.isRefetching}
      onRefresh={() => {
        void backupQuery.refetch();
        void raidQuery.refetch();
      }}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {data ? (
        <>
          <StatMiniGrid
            items={[
              { label: t('Backup Jobs'), value: String(jobs.length) },
              { label: t('Snapshots / Runs'), value: String(history.length) },
              { label: t('RAID Arrays'), value: String(arrays.length) },
            ]}
          />

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Backup Jobs')}</Text>
              {canManage ? (
                <Button
                  label={t('Test Backup')}
                  size="sm"
                  variant="secondary"
                  loading={testBackup.isPending}
                  onPress={() => testBackup.mutate()}
                />
              ) : null}
            </View>
            {jobs.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No backup jobs configured yet.')}</Text>
              </View>
            ) : (
              jobs.map((job, idx) => (
                <ListRow
                  key={job.id}
                  title={job.name}
                  subtitle={`${job.type} · ${job.schedule} · ${job.lastRun}`}
                  trailing={
                    <StatusPill
                      label={job.status}
                      tone={
                        job.status === 'Success'
                          ? 'success'
                          : job.status === 'Failed'
                            ? 'danger'
                            : 'neutral'
                      }
                    />
                  }
                  borderBottom={idx < jobs.length - 1}
                />
              ))
            )}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Recent Backup History')}</Text>
            </View>
            {history.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No backup archives recorded yet.')}</Text>
              </View>
            ) : (
              history.slice(0, 20).map((item, idx) => (
                <ListRow
                  key={item.id}
                  title={item.name}
                  subtitle={`${item.type} · ${item.size} · ${item.date}`}
                  trailing={
                    <StatusPill
                      label={item.status}
                      tone={item.status === 'Success' ? 'success' : 'danger'}
                    />
                  }
                  borderBottom={idx < Math.min(history.length, 20) - 1}
                />
              ))
            )}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Software RAID (mdadm)')}</Text>
            </View>
            {arrays.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No software RAID arrays detected.')}</Text>
              </View>
            ) : (
              arrays.map((arr, idx) => (
                <ListRow
                  key={arr.name}
                  title={`${arr.name} (${arr.level.toUpperCase()})`}
                  subtitle={`${bytes(arr.sizeBytes)} · ${arr.state}`}
                  trailing={
                    <StatusPill
                      label={arr.status}
                      tone={arr.status === 'Healthy' ? 'success' : 'warning'}
                    />
                  }
                  borderBottom={idx < arrays.length - 1}
                />
              ))
            )}
          </Card>
        </>
      ) : null}
    </SettingsSectionShell>
  );
}
