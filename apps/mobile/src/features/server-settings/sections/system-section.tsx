// Author: RAUSHAN KUMAR CHAUDHARY
import type { EnvironmentSettings, LocaleSettings, SystemInfo } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { uptimeLong } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useMobileServerApi } from '@/lib/use-server-api';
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
  const { scopeId, api, can, activePeer, invalidate } = useMobileServerApi(serverId);
  const canRead = can('system:config');
  const canPower = canManage && can('system:power');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [hostnameSheet, setHostnameSheet] = useState(false);
  const [hostnameInput, setHostnameInput] = useState('');
  const [domainInput, setDomainInput] = useState('');
  const [confirmShutdown, setConfirmShutdown] = useState(false);

  const infoQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'system'],
    queryFn: () => api<SystemInfo>('/server/system'),
    enabled: Boolean(serverId && canRead),
  });
  const localeQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'locale'],
    queryFn: () => api<LocaleSettings>('/server/system/locale'),
    enabled: Boolean(serverId && canRead),
  });
  const envQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'environment'],
    queryFn: () => api<EnvironmentSettings>('/server/system/environment'),
    enabled: Boolean(serverId && canRead),
  });

  const saveIdentity = useMutation({
    mutationFn: async () => {
      const nextHost = hostnameInput.trim();
      const nextDomain = domainInput.trim();
      if (nextHost && nextHost !== infoQuery.data?.hostname) {
        await api('/server/system/hostname', {
          method: 'POST',
          body: JSON.stringify({ hostname: nextHost }),
          requiresStepUp: true,
          targetResource: nextHost,
          remoteActionLabel: `Change hostname to ${nextHost}`,
        });
      }
      if (nextDomain !== (infoQuery.data?.domain ?? '')) {
        await api('/server/system/domain', {
          method: 'POST',
          body: JSON.stringify({ domain: nextDomain }),
          requiresStepUp: true,
          targetResource: nextDomain || '(clear)',
          remoteActionLabel: `Change DNS domain to ${nextDomain || '(none)'}`,
        });
      }
    },
    onSuccess: () => {
      setHostnameSheet(false);
      setFeedback({ tone: 'ok', text: t('System identity updated.') });
      void invalidate(['server', scopeId, 'settings', 'system']);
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
      api('/server/system/shutdown', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: activePeer?.displayName ?? infoQuery.data?.hostname ?? 'server',
        remoteActionLabel: 'Shut down server',
      }),
    onSuccess: () => {
      setConfirmShutdown(false);
      setFeedback({
        tone: 'ok',
        text: t('The server is shutting down and will remain offline until powered back on.'),
      });
    },
    onError: (err) => {
      setConfirmShutdown(false);
      const msg = err instanceof Error ? err.message : t('Shutdown failed.');
      setFeedback({
        tone: /restarting|offline|disconnect|timed out/i.test(msg) ? 'ok' : 'error',
        text: msg,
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

          {canPower ? (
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
