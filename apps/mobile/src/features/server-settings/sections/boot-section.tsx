// Author: RAUSHAN KUMAR CHAUDHARY
import type { BootloaderConfig, BootSummary, KernelInfo } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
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

export function BootSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, activePeer } = useMobileServerApi(serverId);
  const canRead = can('packages:manage');
  const canPower = canManage && can('system:power');
  const [confirmReboot, setConfirmReboot] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);

  const bootQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'boot'],
    queryFn: () => api<BootSummary>('/server/boot'),
    enabled: Boolean(serverId && canRead),
  });
  const kernelQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'boot', 'kernel'],
    queryFn: () => api<KernelInfo>('/server/boot/kernel'),
    enabled: Boolean(serverId && canRead),
  });
  const loaderQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'boot', 'bootloader'],
    queryFn: () => api<BootloaderConfig>('/server/boot/bootloader'),
    enabled: Boolean(serverId && canRead),
  });

  const rebootMutation = useMutation({
    mutationFn: () =>
      api('/server/boot/reboot', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: activePeer?.displayName ?? 'server',
        remoteActionLabel: 'Reboot server',
      }),
    onSuccess: () => {
      setConfirmReboot(false);
      setFeedback({
        tone: 'ok',
        text: t('Server is restarting. Connectivity will resume automatically once it is back online.'),
      });
    },
    onError: (err) => {
      setConfirmReboot(false);
      const msg = err instanceof Error ? err.message : t('Reboot failed.');
      setFeedback({
        tone: /restarting|disconnect|timed out/i.test(msg) ? 'ok' : 'error',
        text: msg,
      });
    },
  });

  const boot = bootQuery.data;
  const kernel = kernelQuery.data;
  const loader = loaderQuery.data;

  return (
    <SettingsSectionShell
      loading={bootQuery.isPending && !boot}
      error={bootQuery.isError && !boot ? bootQuery.error : null}
      onRetry={() => void bootQuery.refetch()}
      refreshing={bootQuery.isRefetching}
      onRefresh={() => {
        void bootQuery.refetch();
        void kernelQuery.refetch();
        void loaderQuery.refetch();
      }}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {boot ? (
        <>
          <StatMiniGrid
            items={[
              { label: t('Bootloader'), value: (loader?.bootloader ?? boot.bootloader).toUpperCase() },
              { label: t('Kernels'), value: String(boot.kernels.length) },
              {
                label: 'KVM / IOMMU',
                value: kernel?.hardware.kvm ? t('Available') : t('Unavailable'),
                tone: kernel?.hardware.kvm ? 'ok' : 'warn',
              },
            ]}
          />

          {kernel ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Running Kernel')}</Text>
                {canPower ? (
                  <Button
                    label={t('Reboot')}
                    size="sm"
                    variant="danger"
                    onPress={() => setConfirmReboot(true)}
                  />
                ) : null}
              </View>
              <ListRow title={t('Version')} subtitle={kernel.version} borderBottom />
              <ListRow title={t('Architecture')} subtitle={kernel.arch} borderBottom />
              <ListRow title={t('Loaded Modules')} subtitle={String(kernel.modulesLoaded)} borderBottom />
              <ListRow title={t('Boot Parameters')} subtitle={kernel.bootParams || '—'} />
            </Card>
          ) : null}

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Installed Kernels')}</Text>
            </View>
            {boot.kernels.map((k, idx) => (
              <ListRow
                key={k.version}
                title={k.version}
                subtitle={`${k.type}${k.package ? ` · ${k.package}` : ''}`}
                trailing={
                  k.running ? (
                    <StatusPill label={t('Running')} tone="success" />
                  ) : k.isDefault ? (
                    <StatusPill label={t('Default')} tone="neutral" />
                  ) : undefined
                }
                borderBottom={idx < boot.kernels.length - 1}
              />
            ))}
          </Card>

          {kernel && kernel.hardware.checks.length > 0 ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Hardware & Virtualization')}</Text>
              </View>
              {kernel.hardware.checks.map((chk, idx) => (
                <ListRow
                  key={chk.label}
                  title={chk.label}
                  subtitle={chk.value}
                  trailing={
                    <StatusPill
                      label={chk.ok ? t('OK') : t('Off')}
                      tone={chk.ok ? 'success' : 'neutral'}
                    />
                  }
                  borderBottom={idx < kernel.hardware.checks.length - 1}
                />
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      <ConfirmSheet
        visible={confirmReboot}
        title={t('Reboot server?')}
        message={t('The server will restart and briefly disconnect active sessions.')}
        confirmLabel={t('Reboot')}
        danger
        loading={rebootMutation.isPending}
        onCancel={() => setConfirmReboot(false)}
        onConfirm={() => rebootMutation.mutate()}
      />
    </SettingsSectionShell>
  );
}
