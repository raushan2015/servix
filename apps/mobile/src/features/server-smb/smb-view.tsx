// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbConnection, SmbShare, SmbSummary, SmbUser } from '@servix/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { hasAreaAccess, hasPermission, useMe } from '@/features/profile/api/queries';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { useCurrentServer } from '@/features/servers/server-context';
import {
  type FeedbackBannerState,
  FilterPills,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '@/features/server-settings/shared';
import { bytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors } from '@/lib/theme';
import { useMobileServerApi } from '@/lib/use-server-api';

type SmbTab = 'shares' | 'connections' | 'users';

export function SmbView() {
  const { server, serverId, activePeer, isRemotePeer, hasScope } = useCurrentServer();
  const { peerId, scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const meQuery = useMe(serverId);
  const allowed = !meQuery.data || hasAreaAccess(meQuery.data, 'files');
  const canRead = can('smb:read');
  const canManage = isRemotePeer
    ? Boolean(activePeer?.supportsRemoteAdmin) && hasScope('smb:manage')
    : !meQuery.data || hasPermission(meQuery.data, 'server:manage');

  const [tab, setTab] = useState<SmbTab>('shares');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [confirmInstallSamba, setConfirmInstallSamba] = useState(false);
  const [pendingDeleteShare, setPendingDeleteShare] = useState<SmbShare | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [shareName, setShareName] = useState('');
  const [sharePath, setSharePath] = useState('/srv/');
  const [shareComment, setShareComment] = useState('');
  const [guestOk, setGuestOk] = useState(false);
  const [readOnly, setReadOnly] = useState(false);

  const summaryQuery = useQuery({
    queryKey: ['server', scopeId, 'smb', 'summary'],
    queryFn: () => api<SmbSummary>('/server/smb'),
    enabled: Boolean(serverId && allowed && canRead),
  });
  const sharesQuery = useQuery({
    queryKey: ['server', scopeId, 'smb', 'shares'],
    queryFn: () => api<SmbShare[]>('/server/smb/shares'),
    enabled: Boolean(serverId && allowed && canRead),
  });
  const connQuery = useQuery({
    queryKey: ['server', scopeId, 'smb', 'connections'],
    queryFn: () => api<SmbConnection[]>('/server/smb/connections'),
    enabled: Boolean(serverId && allowed && canRead && tab === 'connections'),
  });
  const usersQuery = useQuery({
    queryKey: ['server', scopeId, 'smb', 'users'],
    queryFn: () => api<SmbUser[]>('/server/smb/users'),
    enabled: Boolean(serverId && allowed && canRead && tab === 'users'),
  });

  const installSamba = useMutation({
    mutationFn: () =>
      api('/server/smb/install', {
        method: 'POST',
        body: '{}',
        requiresStepUp: true,
        remoteActionLabel: 'Install Samba service',
      }),
    onSuccess: () => {
      setConfirmInstallSamba(false);
      setFeedback({ tone: 'ok', text: t('Samba installation started.') });
      void invalidate(['server', scopeId, 'smb']);
    },
    onError: (err) => {
      setConfirmInstallSamba(false);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not install Samba.'),
      });
    },
  });

  const serviceMutation = useMutation({
    mutationFn: (action: 'start' | 'stop' | 'restart') =>
      api('/server/smb/service', {
        method: 'POST',
        body: JSON.stringify({ action }),
        requiresStepUp: true,
        targetResource: 'smbd',
        remoteActionLabel: `${action} Samba service`,
      }),
    onSuccess: (_res, action) => {
      setFeedback({ tone: 'ok', text: t('Samba service {action} completed.', { action }) });
      void invalidate(['server', scopeId, 'smb']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Samba service action failed.'),
      }),
  });

  const createShare = useMutation({
    mutationFn: () =>
      api('/server/smb/shares', {
        method: 'POST',
        body: JSON.stringify({
          name: shareName.trim(),
          path: sharePath.trim(),
          comment: shareComment.trim(),
          enabled: true,
          browseable: true,
          guestOk,
          readOnly,
          hideUnreadable: false,
          recycleBin: false,
          audit: false,
          customVfs: '',
          hostsAllow: '',
          hostsDeny: '',
          grants: guestOk
            ? [{ kind: 'everyone', name: '', level: readOnly ? 'read' : 'write' }]
            : [{ kind: 'users', name: '', level: readOnly ? 'read' : 'write' }],
        }),
        requiresStepUp: true,
        targetResource: shareName.trim(),
        remoteActionLabel: `Create SMB share ${shareName.trim()}`,
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setShareName('');
      setShareComment('');
      setFeedback({ tone: 'ok', text: t('SMB share created.') });
      void invalidate(['server', scopeId, 'smb']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not create SMB share.'),
      }),
  });

  const deleteShare = useMutation({
    mutationFn: (name: string) =>
      api('/server/smb/shares/delete', {
        method: 'POST',
        body: JSON.stringify({ name }),
        requiresStepUp: true,
        targetResource: name,
        remoteActionLabel: `Delete SMB share ${name}`,
      }),
    onSuccess: () => {
      setPendingDeleteShare(null);
      setFeedback({ tone: 'ok', text: t('SMB share deleted.') });
      void invalidate(['server', scopeId, 'smb']);
    },
    onError: (err) => {
      setPendingDeleteShare(null);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not delete share.'),
      });
    },
  });

  if (!allowed) {
    return (
      <View style={styles.screen}>
        <AppHeader showBack activeNav="smb" title={t('SMB Shares')} subtitle={activePeer?.displayName ?? server.name} />
        <View style={styles.centered}>
          <EmptyState
            title={t('Access restricted')}
            description={t('Your account does not have permission to view SMB Shares.')}
          />
        </View>
      </View>
    );
  }

  const summary = summaryQuery.data;
  const shares = sharesQuery.data ?? [];
  const connections = connQuery.data ?? [];
  const users = usersQuery.data ?? [];

  return (
    <View style={styles.screen}>
      <AppHeader
        showBack
        activeNav="smb"
        title={t('SMB Shares')}
        subtitle={activePeer?.displayName ?? server.name}
      />

      <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
        <RemotePeerBanner />
      </View>

      <SettingsSectionShell key={peerId ?? serverId}
        loading={summaryQuery.isPending && !summary}
        error={summaryQuery.isError && !summary ? summaryQuery.error : null}
        onRetry={() => void summaryQuery.refetch()}
        refreshing={summaryQuery.isRefetching || sharesQuery.isRefetching}
        onRefresh={() => {
          void summaryQuery.refetch();
          void sharesQuery.refetch();
          if (tab === 'connections') void connQuery.refetch();
          if (tab === 'users') void usersQuery.refetch();
        }}
        feedback={feedback}
        onDismissFeedback={() => setFeedback(null)}
      >
        {summary && !summary.service.installed ? (
          <Card style={sectionStyles.cardPad}>
            <Text style={sectionStyles.sectionTitle}>{t('Samba is not installed')}</Text>
            <Text style={sectionStyles.mutedText}>
              {t('Install Samba to share folders over SMB/CIFS with Windows, macOS, and Linux devices.')}
            </Text>
            {canManage ? (
              <View style={sectionStyles.rowActions}>
                <Button
                  label={t('Install Samba')}
                  size="sm"
                  loading={installSamba.isPending}
                  onPress={() => setConfirmInstallSamba(true)}
                />
              </View>
            ) : null}
          </Card>
        ) : summary ? (
          <>
            <StatMiniGrid
              items={[
                {
                  label: 'Samba',
                  value: summary.service.running ? t('Running') : t('Stopped'),
                  tone: summary.service.running ? 'ok' : 'error',
                },
                { label: t('Shares'), value: `${summary.activeShares}/${summary.totalShares}` },
                { label: t('Used'), value: bytes(summary.totalSizeBytes) },
              ]}
            />

            {canManage ? (
              <Card style={sectionStyles.cardPad}>
                <View style={sectionStyles.rowActions}>
                  <Button
                    label={t('New Share')}
                    size="sm"
                    onPress={() => setCreateOpen(true)}
                  />
                  <Button
                    label={summary.service.running ? t('Restart') : t('Start')}
                    size="sm"
                    variant="secondary"
                    loading={serviceMutation.isPending}
                    onPress={() =>
                      serviceMutation.mutate(summary.service.running ? 'restart' : 'start')
                    }
                  />
                </View>
              </Card>
            ) : null}

            <FilterPills<SmbTab>
              value={tab}
              onChange={setTab}
              options={[
                { key: 'shares', label: t('Shares') },
                { key: 'connections', label: t('Connections') },
                { key: 'users', label: t('Users') },
              ]}
            />

            {tab === 'shares' ? (
              <Card padded={false}>
                {shares.length === 0 ? (
                  <View style={sectionStyles.cardPad}>
                    <Text style={sectionStyles.mutedText}>{t('No SMB shares configured yet.')}</Text>
                  </View>
                ) : (
                  shares.map((sh, idx) => (
                    <ListRow
                      key={sh.name}
                      title={sh.name}
                      subtitle={`${sh.path} · ${sh.accessLabel} (${sh.whoLabel})`}
                      trailing={
                        <View style={sectionStyles.rowActions}>
                          <StatusPill
                            label={sh.enabled ? t('Active') : t('Disabled')}
                            tone={sh.enabled ? 'success' : 'neutral'}
                          />
                          {canManage && sh.managed ? (
                            <Button
                              label={t('Delete')}
                              size="sm"
                              variant="ghost"
                              onPress={() => setPendingDeleteShare(sh)}
                            />
                          ) : null}
                        </View>
                      }
                      borderBottom={idx < shares.length - 1}
                    />
                  ))
                )}
              </Card>
            ) : null}

            {tab === 'connections' ? (
              <Card padded={false}>
                {connections.length === 0 ? (
                  <View style={sectionStyles.cardPad}>
                    <Text style={sectionStyles.mutedText}>{t('No active SMB client connections.')}</Text>
                  </View>
                ) : (
                  connections.map((c, idx) => (
                    <ListRow
                      key={`${c.pid}-${c.ip}-${idx}`}
                      title={`${c.user} → ${c.shares.join(', ') || '—'}`}
                      subtitle={`${c.ip} · ${c.protocol ?? 'SMB'}`}
                      borderBottom={idx < connections.length - 1}
                    />
                  ))
                )}
              </Card>
            ) : null}

            {tab === 'users' ? (
              <Card padded={false}>
                {users.length === 0 ? (
                  <View style={sectionStyles.cardPad}>
                    <Text style={sectionStyles.mutedText}>{t('No Samba users configured.')}</Text>
                  </View>
                ) : (
                  users.map((u, idx) => (
                    <ListRow
                      key={u.name}
                      title={u.name}
                      subtitle={u.fullName || u.groups.join(', ') || '—'}
                      trailing={
                        <StatusPill
                          label={u.enabled ? t('Active') : t('Disabled')}
                          tone={u.enabled ? 'success' : 'neutral'}
                        />
                      }
                      borderBottom={idx < users.length - 1}
                    />
                  ))
                )}
              </Card>
            ) : null}
          </>
        ) : null}
      </SettingsSectionShell>

      <Sheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('Create SMB Share')}
      >
        <View style={sectionStyles.sheetStack}>
          <TextField
            label={t('Share Name')}
            placeholder="media"
            value={shareName}
            onChangeText={setShareName}
            autoCapitalize="none"
          />
          <TextField
            label={t('Folder Path')}
            placeholder="/srv/media"
            value={sharePath}
            onChangeText={setSharePath}
            autoCapitalize="none"
          />
          <TextField
            label={t('Description (optional)')}
            value={shareComment}
            onChangeText={setShareComment}
          />
          <Switch label={t('Allow Guest Access')} value={guestOk} onValueChange={setGuestOk} />
          <Switch label={t('Read Only')} value={readOnly} onValueChange={setReadOnly} />
          <Button
            label={t('Create Share')}
            loading={createShare.isPending}
            disabled={!shareName.trim() || !sharePath.trim()}
            onPress={() => createShare.mutate()}
          />
        </View>
      </Sheet>

      <ConfirmSheet
        visible={confirmInstallSamba}
        title={t('Install Samba?')}
        message={t('Install Samba (smbd) packages and enable SMB/CIFS file sharing on this server? This will install system packages and may open SMB ports on the local network.')}
        confirmLabel={t('Install Samba')}
        loading={installSamba.isPending}
        onCancel={() => setConfirmInstallSamba(false)}
        onConfirm={() => installSamba.mutate()}
      />

      <ConfirmSheet
        visible={Boolean(pendingDeleteShare)}
        title={t('Delete SMB share?')}
        message={t('Remove the SMB share "{name}" ({path}) from Samba configuration? Files on disk will not be deleted.', {
          name: pendingDeleteShare?.name ?? '',
          path: pendingDeleteShare?.path ?? '',
        })}
        confirmLabel={t('Delete Share')}
        danger
        loading={deleteShare.isPending}
        onCancel={() => setPendingDeleteShare(null)}
        onConfirm={() => {
          if (pendingDeleteShare) deleteShare.mutate(pendingDeleteShare.name);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
});
