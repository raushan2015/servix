import type { EnvironmentSettings, LocaleSettings, SystemInfo } from '@servix/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { serverApi } from '@/lib/api';
import { uptimeLong } from '@/lib/format';
import { t } from '@/lib/i18n';
import { withStepUp } from '@/lib/step-up';
import {
  type FeedbackBannerState,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

export function SystemSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [hostnameSheet, setHostnameSheet] = useState(false);
  const [hostnameInput, setHostnameInput] = useState('');
  const [domainInput, setDomainInput] = useState('');
  const [confirmShutdown, setConfirmShutdown] = useState(false);

  const infoQuery = useQuery({
    queryKey: ['server', serverId, 'settings', 'system'],
    queryFn: () => serverApi<SystemInfo>(serverId, '/server/system'),
  });
  const localeQuery = useQuery({
    queryKey: ['server', serverId, 'settings', 'locale'],
    queryFn: () => serverApi<LocaleSettings>(serverId, '/server/system/locale'),
  });
  const envQuery = useQuery({
    queryKey: ['server', serverId, 'settings', 'environment'],
    queryFn: () => serverApi<EnvironmentSettings>(serverId, '/server/system/environment'),
  });

  const saveIdentity = useMutation({
    mutationFn: async () => {
      const nextHost = hostnameInput.trim();
      const nextDomain = domainInput.trim();
      if (nextHost && nextHost !== infoQuery.data?.hostname) {
        await withStepUp(serverId, () =>
          serverApi(serverId, '/server/system/hostname', {
            method: 'POST',
            body: JSON.stringify({ hostname: nextHost }),
          }),
        );
      }
      if (nextDomain !== (infoQuery.data?.domain ?? '')) {
        await withStepUp(serverId, () =>
          serverApi(serverId, '/server/system/domain', {
            method: 'POST',
            body: JSON.stringify({ domain: nextDomain }),
          }),
        );
      }
    },
    onSuccess: () => {
      setHostnameSheet(false);
      setFeedback({ tone: 'ok', text: t('System identity updated.') });
      void qc.invalidateQueries({ queryKey: ['server', serverId, 'settings', 'system'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not update system identity.'),
      });
    },
  });

  const shutdownMutation = useMutation({
    mutationFn: () =>
      withStepUp(serverId, () =>
        serverApi(serverId, '/server/system/shutdown', { method: 'POST', body: '{}' }),
      ),
    onSuccess: () => {
      setConfirmShutdown(false);
      setFeedback({ tone: 'ok', text: t('Shutdown signal sent to server.') });
    },
    onError: (err) => {
      setConfirmShutdown(false);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Shutdown failed.'),
      });
    },
  });

  const info = infoQuery.data;
  const locale = localeQuery.data;
  const envVars = envQuery.data?.file ?? [];

  return (
    <SettingsSectionShell
      loading={infoQuery.isPending && !info}
      error={infoQuery.isError && !info ? infoQuery.error : null}
      onRetry={() => void infoQuery.refetch()}
      refreshing={infoQuery.isRefetching}
      onRefresh={() => {
        void infoQuery.refetch();
        void localeQuery.refetch();
        void envQuery.refetch();
      }}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {info ? (
        <>
          <StatMiniGrid
            items={[
              { label: t('Uptime'), value: uptimeLong(info.uptimeSeconds) },
              { label: t('Architecture'), value: info.arch },
              { label: t('Boot Mode'), value: info.bootMode.toUpperCase() },
            ]}
          />

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('System Identity')}</Text>
              {canManage ? (
                <Button
                  label={t('Edit')}
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    setHostnameInput(info.hostname);
                    setDomainInput(info.domain ?? '');
                    setHostnameSheet(true);
                  }}
                />
              ) : null}
            </View>
            <ListRow title={t('Hostname')} subtitle={info.hostname} borderBottom />
            <ListRow title={t('FQDN')} subtitle={info.fqdn || '—'} borderBottom />
            <ListRow title={t('Operating System')} subtitle={info.osName} borderBottom />
            <ListRow title={t('Kernel')} subtitle={info.kernel} borderBottom />
            <ListRow
              title={t('System Type')}
              subtitle={
                info.virtualization
                  ? `${info.systemType} (${info.virtualization})`
                  : info.systemType
              }
              borderBottom
            />
            <ListRow
              title={t('Machine ID')}
              subtitle={info.machineId ? info.machineId.slice(0, 24) : '—'}
            />
          </Card>

          {locale ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Locale & Keyboard')}</Text>
              </View>
              <ListRow title="LANG" subtitle={locale.lang || '—'} borderBottom />
              <ListRow title={t('Keyboard')} subtitle={locale.keyboard ?? '—'} borderBottom />
              <ListRow title={t('Console Font')} subtitle={locale.font ?? '—'} />
            </Card>
          ) : null}

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Environment Variables')}</Text>
              <StatusPill label={String(envVars.length)} tone="neutral" />
            </View>
            {envVars.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>
                  {t('No global environment variables configured.')}
                </Text>
              </View>
            ) : (
              envVars.slice(0, 20).map((entry, idx) => (
                <ListRow
                  key={entry.key}
                  title={entry.key}
                  subtitle={entry.value || '—'}
                  borderBottom={idx < Math.min(envVars.length, 20) - 1}
                />
              ))
            )}
          </Card>

          {canManage ? (
            <Card style={sectionStyles.cardPad}>
              <Text style={sectionStyles.sectionTitle}>{t('Power')}</Text>
              <View style={sectionStyles.rowActions}>
                <Button
                  label={t('Shut Down Server')}
                  variant="danger"
                  size="sm"
                  onPress={() => setConfirmShutdown(true)}
                />
              </View>
            </Card>
          ) : null}
        </>
      ) : null}

      <Sheet
        visible={hostnameSheet}
        onClose={() => setHostnameSheet(false)}
        title={t('Edit System Identity')}
      >
        <View style={sectionStyles.sheetStack}>
          <TextField
            label={t('Hostname')}
            value={hostnameInput}
            onChangeText={setHostnameInput}
            autoCapitalize="none"
          />
          <TextField
            label={t('Domain (optional)')}
            placeholder="local"
            value={domainInput}
            onChangeText={setDomainInput}
            autoCapitalize="none"
          />
          <Button
            label={t('Save Changes')}
            loading={saveIdentity.isPending}
            onPress={() => saveIdentity.mutate()}
          />
        </View>
      </Sheet>

      <ConfirmSheet
        visible={confirmShutdown}
        title={t('Shut down server?')}
        message={t('The server will power off immediately and become unreachable until turned back on.')}
        confirmLabel={t('Shut Down')}
        danger
        loading={shutdownMutation.isPending}
        onCancel={() => setConfirmShutdown(false)}
        onConfirm={() => shutdownMutation.mutate()}
      />
    </SettingsSectionShell>
  );
}
