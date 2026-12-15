// Author: RAUSHAN KUMAR CHAUDHARY
import type { RemoteAccessOverview } from '@servix/types';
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
import { t } from '@/lib/i18n';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

export function RemoteAccessSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('security:manage');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [confirmRestartSsh, setConfirmRestartSsh] = useState(false);
  const [pendingEndPid, setPendingEndPid] = useState<number | null>(null);
  const [addKeyOpen, setAddKeyOpen] = useState(false);
  const [keyUser, setKeyUser] = useState('root');
  const [publicKey, setPublicKey] = useState('');

  const raQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'remote-access'],
    queryFn: () => api<RemoteAccessOverview>('/server/remote-access'),
    enabled: Boolean(serverId && canRead),
  });

  const serviceAction = useMutation({
    mutationFn: (action: 'start' | 'stop' | 'restart') =>
      api('/server/remote-access/service', {
        method: 'POST',
        body: JSON.stringify({ action }),
        requiresStepUp: true,
        targetResource: 'sshd',
        remoteActionLabel: `${action} SSH daemon`,
      }),
    onSuccess: (_res, action) => {
      setConfirmRestartSsh(false);
      setFeedback({ tone: 'ok', text: t('SSH service {action} completed.', { action }) });
      void invalidate(['server', scopeId, 'settings', 'remote-access']);
    },
    onError: (err) => {
      setConfirmRestartSsh(false);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('SSH service action failed.'),
      });
    },
  });

  const addSshKey = useMutation({
    mutationFn: () =>
      api('/server/remote-access/keys', {
        method: 'POST',
        body: JSON.stringify({ user: keyUser.trim() || 'root', key: publicKey.trim() }),
        requiresStepUp: true,
        targetResource: keyUser.trim() || 'root',
        remoteActionLabel: `Add SSH authorized key for ${keyUser.trim() || 'root'}`,
      }),
    onSuccess: () => {
      setAddKeyOpen(false);
      setPublicKey('');
      setFeedback({ tone: 'ok', text: t('SSH public key added.') });
      void invalidate(['server', scopeId, 'settings', 'remote-access']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not add SSH key.'),
      }),
  });

  const terminateSession = useMutation({
    mutationFn: (pid: number) =>
      api('/server/remote-access/sessions/terminate', {
        method: 'POST',
        body: JSON.stringify({ pid }),
        requiresStepUp: true,
        targetResource: `SSH PID ${pid}`,
        remoteActionLabel: `Terminate SSH session PID ${pid}`,
      }),
    onSuccess: () => {
      setPendingEndPid(null);
      setFeedback({ tone: 'ok', text: t('SSH session terminated.') });
      void invalidate(['server', scopeId, 'settings', 'remote-access']);
    },
    onError: (err) => {
      setPendingEndPid(null);
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not terminate session.'),
      });
    },
  });

  const data = raQuery.data;

  return (
    <SettingsSectionShell
      loading={raQuery.isPending && !data}
      error={raQuery.isError && !data ? raQuery.error : null}
      onRetry={() => void raQuery.refetch()}
      refreshing={raQuery.isRefetching}
      onRefresh={() => void raQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {data ? (
        <>
          <StatMiniGrid
            items={[
              {
                label: 'SSH',
                value: data.status.running ? t('Running') : t('Stopped'),
                tone: data.status.running ? 'ok' : 'error',
              },
              { label: t('Port'), value: String(data.connection.port) },
              { label: t('Sessions'), value: String(data.sessions.length) },
            ]}
          />

          <Card style={sectionStyles.cardPad}>
            <Text style={sectionStyles.sectionTitle}>{t('SSH Service')}</Text>
            <Text style={sectionStyles.mutedText}>
              {data.status.version ?? t('OpenSSH Server')} · {`ssh ${data.connection.user ?? 'root'}@${data.connection.ip ?? data.connection.hostname} -p ${data.connection.port}`}
            </Text>
            {canManage ? (
              <View style={sectionStyles.rowActions}>
                <Button
                  label={t('Restart SSH')}
                  size="sm"
                  variant="secondary"
                  loading={serviceAction.isPending}
                  onPress={() => setConfirmRestartSsh(true)}
                />
                {!data.status.running ? (
                  <Button
                    label={t('Start SSH')}
                    size="sm"
                    onPress={() => serviceAction.mutate('start')}
                  />
                ) : null}
              </View>
            ) : null}
          </Card>

          {data.config ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('SSH Configuration')}</Text>
              </View>
              <ListRow title={t('Root Login')} subtitle={data.config.permitRootLogin} borderBottom />
              <ListRow
                title={t('Password Auth')}
                subtitle={data.config.passwordAuthentication ? t('Enabled') : t('Disabled')}
                borderBottom
              />
              <ListRow
                title={t('Public Key Auth')}
                subtitle={data.config.pubkeyAuthentication ? t('Enabled') : t('Disabled')}
                borderBottom
              />
              <ListRow title={t('Max Auth Tries')} subtitle={String(data.config.maxAuthTries)} />
            </Card>
          ) : null}

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Authorized Keys')}</Text>
              {canManage ? (
                <Button
                  label={t('Add Key')}
                  size="sm"
                  variant="secondary"
                  onPress={() => setAddKeyOpen(true)}
                />
              ) : null}
            </View>
            {data.keys.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No authorized SSH keys found.')}</Text>
              </View>
            ) : (
              data.keys.map((k, idx) => (
                <ListRow
                  key={`${k.user}-${k.fingerprint}-${idx}`}
                  title={`${k.user} · ${k.label}`}
                  subtitle={k.comment || k.fingerprint}
                  borderBottom={idx < data.keys.length - 1}
                />
              ))
            )}
          </Card>

          <Card padded={false}>
            <View style={sectionStyles.cardHeader}>
              <Text style={sectionStyles.sectionTitle}>{t('Active SSH Sessions')}</Text>
              <StatusPill label={String(data.sessions.length)} tone="neutral" />
            </View>
            {data.sessions.length === 0 ? (
              <View style={sectionStyles.cardPad}>
                <Text style={sectionStyles.mutedText}>{t('No active SSH sessions.')}</Text>
              </View>
            ) : (
              data.sessions.map((s, idx) => (
                <ListRow
                  key={s.pid}
                  title={`${s.user} (${s.kind})`}
                  subtitle={`${s.ip ?? '—'} · PID ${s.pid}`}
                  trailing={
                    canManage ? (
                      <Button
                        label={t('End')}
                        size="sm"
                        variant="ghost"
                        onPress={() => setPendingEndPid(s.pid)}
                      />
                    ) : null
                  }
                  borderBottom={idx < data.sessions.length - 1}
                />
              ))
            )}
          </Card>
        </>
      ) : null}

      <Sheet
        visible={addKeyOpen}
        onClose={() => setAddKeyOpen(false)}
        title={t('Add SSH Public Key')}
      >
        <View style={sectionStyles.sheetStack}>
          <TextField
            label={t('Linux User')}
            value={keyUser}
            onChangeText={setKeyUser}
            autoCapitalize="none"
          />
          <TextField
            label={t('Public Key')}
            placeholder="ssh-ed25519 AAAA..."
            value={publicKey}
            onChangeText={setPublicKey}
            multiline
          />
          <Button
            label={t('Add Key')}
            loading={addSshKey.isPending}
            disabled={!publicKey.trim()}
            onPress={() => addSshKey.mutate()}
          />
        </View>
      </Sheet>

      <ConfirmSheet
        visible={confirmRestartSsh}
        title={t('Restart SSH service?')}
        message={t('Restart the OpenSSH daemon on port {port}? New connections may pause briefly while sshd reloads.', {
          port: data?.connection.port ?? 22,
        })}
        confirmLabel={t('Restart SSH')}
        loading={serviceAction.isPending}
        onCancel={() => setConfirmRestartSsh(false)}
        onConfirm={() => serviceAction.mutate('restart')}
      />

      <ConfirmSheet
        visible={pendingEndPid !== null}
        title={t('Terminate SSH session?')}
        message={t('Disconnect active SSH session PID {pid}?', {
          pid: pendingEndPid ?? 0,
        })}
        confirmLabel={t('End Session')}
        danger
        loading={terminateSession.isPending}
        onCancel={() => setPendingEndPid(null)}
        onConfirm={() => {
          if (pendingEndPid !== null) terminateSession.mutate(pendingEndPid);
        }}
      />
    </SettingsSectionShell>
  );
}
