// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageInfo, UpgradablePackage } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { ListRow } from '@/components/list-row';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { qs } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

interface PackagesSummary {
  packageManager: string | null;
  installedCount?: number;
  updates?: {
    available: number | null;
    security: number | null;
    checkedAt: string | null;
  };
}

export function PackagesSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('packages:manage');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [confirmUpgradeAll, setConfirmUpgradeAll] = useState(false);
  const [pendingInstallPkg, setPendingInstallPkg] = useState<PackageInfo | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'packages'],
    queryFn: () => api<PackagesSummary>('/server/packages'),
    enabled: Boolean(serverId && canRead),
  });
  const upgradableQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'packages', 'upgradable'],
    queryFn: () => api<UpgradablePackage[]>('/server/packages/upgradable'),
    enabled: Boolean(serverId && canRead),
  });
  const searchQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'packages', 'search', search],
    queryFn: () =>
      api<PackageInfo[]>(`/server/packages/search${qs({ q: search.trim() })}`),
    enabled: canRead && search.trim().length >= 2,
  });

  const checkUpdates = useMutation({
    mutationFn: () =>
      api('/server/updates/check', {
        method: 'POST',
        body: '{}',
        remoteActionLabel: 'Check system package updates',
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('Package index refreshed.') });
      void invalidate(['server', scopeId, 'settings', 'packages']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not check updates.'),
      }),
  });

  const upgradeAll = useMutation({
    mutationFn: () =>
      api('/server/updates/upgrade', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        targetResource: 'all-packages',
        remoteActionLabel: 'Upgrade all system packages',
      }),
    onSuccess: () => {
      setConfirmUpgradeAll(false);
      setFeedback({ tone: 'ok', text: t('System upgrade started.') });
      void invalidate(['server', scopeId, 'settings', 'packages']);
    },
    onError: (err) => {
      setConfirmUpgradeAll(false);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('System upgrade failed.'),
      });
    },
  });

  const installPkg = useMutation({
    mutationFn: (name: string) =>
      api('/server/packages/install', {
        method: 'POST',
        body: JSON.stringify({ name }),
        requiresStepUp: true,
        targetResource: name,
        remoteActionLabel: `Install package ${name}`,
      }),
    onSuccess: (_res, name) => {
      setPendingInstallPkg(null);
      setFeedback({ tone: 'ok', text: t('Started installing {name}.', { name }) });
      void invalidate(['server', scopeId, 'settings', 'packages']);
    },
    onError: (err) => {
      setPendingInstallPkg(null);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Install failed.'),
      });
    },
  });

  const summary = summaryQuery.data;
  const upgradable = upgradableQuery.data ?? [];
  const searchResults = searchQuery.data ?? [];

  return (
    <SettingsSectionShell
      loading={summaryQuery.isPending && !summary}
      error={summaryQuery.isError && !summary ? summaryQuery.error : null}
      onRetry={() => void summaryQuery.refetch()}
      refreshing={summaryQuery.isRefetching}
      onRefresh={() => {
        void summaryQuery.refetch();
        void upgradableQuery.refetch();
      }}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      <StatMiniGrid
        items={[
          { label: t('Manager'), value: summary?.packageManager ?? '—' },
          {
            label: t('Upgradable'),
            value: String(upgradable.length),
            tone: upgradable.length > 0 ? 'warn' : 'ok',
          },
          {
            label: t('Security'),
            value: String(upgradable.filter((u) => u.security).length),
            tone: upgradable.some((u) => u.security) ? 'error' : 'ok',
          },
        ]}
      />

      {canManage ? (
        <Card style={sectionStyles.cardPad}>
          <View style={sectionStyles.rowActions}>
            <Button
              label={t('Check Updates')}
              size="sm"
              variant="secondary"
              loading={checkUpdates.isPending}
              onPress={() => checkUpdates.mutate()}
            />
            {upgradable.length > 0 ? (
              <Button
                label={t('Upgrade All ({count})', { count: upgradable.length })}
                size="sm"
                loading={upgradeAll.isPending}
                onPress={() => setConfirmUpgradeAll(true)}
              />
            ) : null}
          </View>
        </Card>
      ) : null}

      <TextField
        placeholder={t('Search packages to install (e.g. htop, ncdu)…')}
        value={search}
        onChangeText={setSearch}
      />

      {search.trim().length >= 2 ? (
        <Card padded={false}>
          <View style={sectionStyles.cardHeader}>
            <Text style={sectionStyles.sectionTitle}>{t('Search Results')}</Text>
          </View>
          {searchResults.length === 0 ? (
            <View style={sectionStyles.cardPad}>
              <Text style={sectionStyles.mutedText}>
                {searchQuery.isFetching ? t('Searching…') : t('No matching packages.')}
              </Text>
            </View>
          ) : (
            searchResults.slice(0, 25).map((pkg, idx) => (
              <ListRow
                key={pkg.name}
                title={pkg.name}
                subtitle={`${pkg.version} · ${pkg.summary || '—'}`}
                trailing={
                  pkg.installed ? (
                    <StatusPill label={t('Installed')} tone="success" />
                  ) : canManage ? (
                    <Button
                      label={t('Install')}
                      size="sm"
                      variant="secondary"
                      onPress={() => setPendingInstallPkg(pkg)}
                    />
                  ) : null
                }
                borderBottom={idx < Math.min(searchResults.length, 25) - 1}
              />
            ))
          )}
        </Card>
      ) : null}

      <Card padded={false}>
        <View style={sectionStyles.cardHeader}>
          <Text style={sectionStyles.sectionTitle}>{t('Available Updates')}</Text>
        </View>
        {upgradable.length === 0 ? (
          <View style={sectionStyles.cardPad}>
            <Text style={sectionStyles.mutedText}>{t('System is up to date.')}</Text>
          </View>
        ) : (
          upgradable.slice(0, 40).map((u, idx) => (
            <ListRow
              key={u.name}
              title={u.name}
              subtitle={`${u.from ?? '—'} → ${u.to}`}
              trailing={
                u.security ? (
                  <StatusPill label={t('Security')} tone="danger" />
                ) : u.kernel ? (
                  <StatusPill label={t('Kernel')} tone="warning" />
                ) : undefined
              }
              borderBottom={idx < Math.min(upgradable.length, 40) - 1}
            />
          ))
        )}
      </Card>

      <ConfirmSheet
        visible={confirmUpgradeAll}
        title={t('Upgrade {count} packages?', { count: upgradable.length })}
        message={t('Upgrade all {count} available system packages via {manager}? Services may briefly restart during the upgrade.', {
          count: upgradable.length,
          manager: summary?.packageManager ?? t('the package manager'),
        })}
        confirmLabel={t('Upgrade All')}
        loading={upgradeAll.isPending}
        onCancel={() => setConfirmUpgradeAll(false)}
        onConfirm={() => upgradeAll.mutate()}
      />

      <ConfirmSheet
        visible={Boolean(pendingInstallPkg)}
        title={t('Install {name}?', { name: pendingInstallPkg?.name ?? '' })}
        message={t('Install package "{name}" ({version}) on this server via {manager}?', {
          name: pendingInstallPkg?.name ?? '',
          version: pendingInstallPkg?.version ?? 'latest',
          manager: summary?.packageManager ?? t('the package manager'),
        })}
        confirmLabel={t('Install')}
        loading={installPkg.isPending}
        onCancel={() => setPendingInstallPkg(null)}
        onConfirm={() => {
          if (pendingInstallPkg) installPkg.mutate(pendingInstallPkg.name);
        }}
      />
    </SettingsSectionShell>
  );
}
