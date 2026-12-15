// Author: RAUSHAN KUMAR CHAUDHARY
import {
  CONNECT_SCOPE_CATALOG,
  CONNECT_WRITE_OR_STREAM_SCOPES,
  type ConnectPermissionRequestView,
  type ConnectScope,
} from '@servix/types';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Sheet } from '@/components/sheet';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useDecidePermissionRequest } from '../api/actions';
import { useConnectWorkspaceMembers } from '../api/queries';

const WRITE_SET = new Set<string>(CONNECT_WRITE_OR_STREAM_SCOPES);

export function DecidePermissionRequestSheet({
  serverId,
  request,
  currentDelegatedUserId,
  onClose,
}: {
  serverId: string;
  request: ConnectPermissionRequestView | null;
  currentDelegatedUserId: string | null;
  onClose: () => void;
}) {
  const validRequested = useMemo(
    () =>
      (request?.requestedScopes ?? []).filter((s): s is ConnectScope =>
        CONNECT_SCOPE_CATALOG.some((c) => c.scope === s),
      ),
    [request?.requestedScopes],
  );
  const [selected, setSelected] = useState<ConnectScope[]>([]);
  const [delegatedUserId, setDelegatedUserId] = useState<string>('');
  const [note, setNote] = useState('');

  const membersQ = useConnectWorkspaceMembers(serverId, Boolean(request));
  const members = membersQ.data ?? [];
  const decideMut = useDecidePermissionRequest(serverId);

  useEffect(() => {
    if (!request) return;
    setSelected(validRequested);
    setNote('');
    const fallback =
      currentDelegatedUserId ??
      members.find((m) => m.role === 'owner' || m.role === 'admin')?.userId ??
      '';
    setDelegatedUserId(fallback);
  }, [currentDelegatedUserId, members, request, validRequested]);

  if (!request) return null;

  const toggle = (scope: ConnectScope) =>
    setSelected((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));

  const needsDelegation = selected.some((s) => WRITE_SET.has(s));
  const isPartial = selected.length > 0 && selected.length < validRequested.length;
  const resolvedDelegate =
    delegatedUserId ||
    currentDelegatedUserId ||
    members.find((m) => m.role === 'owner' || m.role === 'admin')?.userId ||
    '';

  const submit = (decision: 'approve' | 'partial' | 'reject') => {
    void decideMut
      .mutateAsync({
        id: request.id,
        decision,
        ...(decision !== 'reject'
          ? {
              grantedScopes: selected,
              ...(resolvedDelegate ? { delegatedUserId: resolvedDelegate } : {}),
            }
          : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      })
      .then(onClose);
  };

  return (
    <Sheet
      visible={Boolean(request)}
      title={t('Permission Request')}
      subtitle={request.peerDisplayName}
      onClose={onClose}
      footer={
        <View style={styles.footerRow}>
          <Button
            label={t('Reject')}
            variant="danger"
            disabled={decideMut.isPending}
            onPress={() => submit('reject')}
          />
          <Button
            label={
              isPartial
                ? t('Partial ({count})', { count: selected.length })
                : t('Approve ({count})', { count: selected.length })
            }
            loading={decideMut.isPending}
            disabled={selected.length === 0 || (needsDelegation && !resolvedDelegate)}
            onPress={() => submit(isPartial ? 'partial' : 'approve')}
          />
        </View>
      }
    >
      <View style={styles.stack}>
        {decideMut.error instanceof Error ? (
          <Text style={styles.err}>{decideMut.error.message}</Text>
        ) : null}

        <Card style={styles.card}>
          <Text style={styles.label}>{t('Requested Level')}</Text>
          <Text style={styles.mono}>{request.requestedAccessLevel}</Text>
          {request.requestedByEmail ? (
            <>
              <Text style={styles.label}>{t('Origin Requester')}</Text>
              <Text style={styles.value}>
                {request.requestedByName
                  ? `${request.requestedByName} (${request.requestedByEmail})`
                  : request.requestedByEmail}
              </Text>
            </>
          ) : null}
          {request.reason ? (
            <>
              <Text style={styles.label}>{t('Reason')}</Text>
              <Text style={styles.value}>{request.reason}</Text>
            </>
          ) : null}
        </Card>

        <Text style={styles.sectionTitle}>{t('Delegated Local Account')}</Text>
        <View style={styles.rowWrap}>
          {members.map((m) => (
            <Pressable
              key={m.userId}
              onPress={() => setDelegatedUserId(m.userId)}
              style={[styles.pill, resolvedDelegate === m.userId && styles.pillActive]}
            >
              <Text style={[styles.pillText, resolvedDelegate === m.userId && styles.pillTextActive]}>
                {m.name} ({m.role})
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionTitle}>{t('Capabilities to Approve')}</Text>
        {validRequested.map((scope) => {
          const info = CONNECT_SCOPE_CATALOG.find((c) => c.scope === scope);
          return (
            <Switch
              key={scope}
              label={info ? t(info.label) : scope}
              description={scope}
              value={selected.includes(scope)}
              onValueChange={() => toggle(scope)}
            />
          );
        })}

        <TextField label={t('Note (optional)')} value={note} onChangeText={setNote} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  card: { gap: 4 },
  footerRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
  err: { color: colors.red, fontSize: 12 },
  label: { color: colors.muted, fontSize: 11, marginTop: 4 },
  value: { color: colors.ink, fontSize: 13 },
  mono: { color: colors.brand2, fontSize: 12, fontFamily: 'monospace' },
  sectionTitle: { color: colors.white, fontSize: 13, fontWeight: '700' },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  pill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  pillActive: { borderColor: colors.brand, backgroundColor: colors.navPill },
  pillText: { color: colors.ink2, fontSize: 12 },
  pillTextActive: { color: colors.white, fontWeight: '700' },
});
