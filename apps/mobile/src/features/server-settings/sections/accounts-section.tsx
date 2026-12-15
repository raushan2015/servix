// Author: RAUSHAN KUMAR CHAUDHARY
import type { AccountsOverview } from '@servix/types';
import { useMutation, useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { useMobileServerApi } from '@/lib/use-server-api';
import {
  type FeedbackBannerState,
  FilterPills,
  sectionStyles,
  SettingsSectionShell,
  StatMiniGrid,
} from '../shared';

type AccountsTab = 'users' | 'groups' | 'sessions';

export function AccountsSection({
  serverId,
  canManage,
}: {
  serverId: string;
  canManage: boolean;
}) {
  const { scopeId, api, can, invalidate } = useMobileServerApi(serverId);
  const canRead = can('accounts:manage');
  const [tab, setTab] = useState<AccountsTab>('users');
  const [feedback, setFeedback] = useState<FeedbackBannerState | null>(null);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');

  const accQuery = useQuery({
    queryKey: ['server', scopeId, 'settings', 'accounts'],
    queryFn: () => api<AccountsOverview>('/server/accounts'),
    enabled: Boolean(serverId && canRead),
  });

  const createUser = useMutation({
    mutationFn: () =>
      api('/server/accounts/users', {
        method: 'POST',
        body: JSON.stringify({
          name: username.trim(),
          fullName: fullName.trim() || undefined,
          password,
          shell: '/bin/bash',
        }),
        requiresStepUp: true,
        targetResource: username.trim(),
        remoteActionLabel: `Create Linux user account ${username.trim()}`,
      }),
    onSuccess: () => {
      setCreateUserOpen(false);
      setUsername('');
      setFullName('');
      setPassword('');
      setFeedback({ tone: 'ok', text: t('User account created.') });
      void invalidate(['server', scopeId, 'settings', 'accounts']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not create user.'),
      }),
  });

  const lockUser = useMutation({
    mutationFn: (body: { name: string; locked: boolean }) =>
      api('/server/accounts/users/lock', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        targetResource: body.name,
        remoteActionLabel: `${body.locked ? 'Lock' : 'Unlock'} Linux account ${body.name}`,
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: t('User status updated.') });
      void invalidate(['server', scopeId, 'settings', 'accounts']);
    },
    onError: (err) =>
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : t('Could not update user.'),
      }),
  });

  const data = accQuery.data;
  const regularUsers = (data?.users ?? []).filter((u) => !u.system || u.uid === 0);
  const groups = (data?.groups ?? []).filter((g) => !g.system || g.sudo);

  return (
    <SettingsSectionShell
      loading={accQuery.isPending && !data}
      error={accQuery.isError && !data ? accQuery.error : null}
      onRetry={() => void accQuery.refetch()}
      refreshing={accQuery.isRefetching}
      onRefresh={() => void accQuery.refetch()}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {data ? (
        <>
          <StatMiniGrid
            items={[
              { label: t('Users'), value: String(regularUsers.length) },
              { label: t('Groups'), value: String(data.groups.length) },
              { label: t('Active Sessions'), value: String(data.sessions.length) },
            ]}
          />

          <FilterPills<AccountsTab>
            value={tab}
            onChange={setTab}
            options={[
              { key: 'users', label: t('Users') },
              { key: 'groups', label: t('Groups') },
              { key: 'sessions', label: t('Sessions') },
            ]}
          />

          {tab === 'users' ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Local Users')}</Text>
                {canManage ? (
                  <Button
                    label={t('Add User')}
                    size="sm"
                    onPress={() => setCreateUserOpen(true)}
                  />
                ) : null}
              </View>
              {regularUsers.map((u, idx) => (
                <ListRow
                  key={u.name}
                  title={`${u.name}${u.sudo ? ' (sudo)' : ''}`}
                  subtitle={`UID ${u.uid} · ${u.shell} · ${u.home}`}
                  trailing={
                    <View style={sectionStyles.rowActions}>
                      <StatusPill
                        label={u.locked ? t('Locked') : t('Active')}
                        tone={u.locked ? 'warning' : 'success'}
                      />
                      {canManage && u.uid !== 0 ? (
                        <Button
                          label={u.locked ? t('Unlock') : t('Lock')}
                          size="sm"
                          variant="ghost"
                          onPress={() => lockUser.mutate({ name: u.name, locked: !u.locked })}
                        />
                      ) : null}
                    </View>
                  }
                  borderBottom={idx < regularUsers.length - 1}
                />
              ))}
            </Card>
          ) : null}

          {tab === 'groups' ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Groups')}</Text>
              </View>
              {groups.slice(0, 40).map((g, idx) => (
                <ListRow
                  key={g.name}
                  title={`${g.name} (GID ${g.gid})`}
                  subtitle={
                    g.members.length > 0
                      ? g.members.join(', ')
                      : g.description || t('No members')
                  }
                  trailing={g.sudo ? <StatusPill label="sudo" tone="warning" /> : undefined}
                  borderBottom={idx < Math.min(groups.length, 40) - 1}
                />
              ))}
            </Card>
          ) : null}

          {tab === 'sessions' ? (
            <Card padded={false}>
              <View style={sectionStyles.cardHeader}>
                <Text style={sectionStyles.sectionTitle}>{t('Active Login Sessions')}</Text>
              </View>
              {data.sessions.length === 0 ? (
                <View style={sectionStyles.cardPad}>
                  <Text style={sectionStyles.mutedText}>{t('No active login sessions.')}</Text>
                </View>
              ) : (
                data.sessions.map((s, idx) => (
                  <ListRow
                    key={`${s.user}-${s.line}-${idx}`}
                    title={`${s.user} (${s.line})`}
                    subtitle={`${s.kind.toUpperCase()} · ${s.from ?? 'local'}`}
                    borderBottom={idx < data.sessions.length - 1}
                  />
                ))
              )}
            </Card>
          ) : null}
        </>
      ) : null}

      <Sheet
        visible={createUserOpen}
        onClose={() => setCreateUserOpen(false)}
        title={t('Create Linux User')}
      >
        <View style={sectionStyles.sheetStack}>
          <TextField
            label={t('Username')}
            placeholder="deploy"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
          />
          <TextField
            label={t('Full Name (optional)')}
            value={fullName}
            onChangeText={setFullName}
          />
          <TextField
            label={t('Password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          <Button
            label={t('Create User')}
            loading={createUser.isPending}
            disabled={!username.trim() || !password}
            onPress={() => createUser.mutate()}
          />
        </View>
      </Sheet>
    </SettingsSectionShell>
  );
}
