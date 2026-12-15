// Author: RAUSHAN KUMAR CHAUDHARY
import {
  CONNECT_FULL_ADMIN_SCOPES,
  CONNECT_READ_ONLY_SCOPES,
  CONNECT_SCOPE_CATALOG,
  type ConnectAccessLevel,
  type ConnectPeerView,
  type ConnectScope,
} from '@servix/types';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Sheet } from '@/components/sheet';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useCreatePermissionRequest } from '../api/actions';

export function RequestPermissionsSheet({
  serverId,
  peer,
  onClose,
}: {
  serverId: string;
  peer: ConnectPeerView | null;
  onClose: () => void;
}) {
  const [accessLevel, setAccessLevel] = useState<ConnectAccessLevel>('custom');
  const [selected, setSelected] = useState<ConnectScope[]>(['monitoring:read']);
  const [reason, setReason] = useState('');
  const createMut = useCreatePermissionRequest(serverId);

  useEffect(() => {
    if (!peer) return;
    const valid = peer.outboundPermissions.filter((s): s is ConnectScope =>
      CONNECT_SCOPE_CATALOG.some((c) => c.scope === s),
    );
    setSelected(valid.length ? valid : ['monitoring:read']);
    setAccessLevel('custom');
    setReason('');
  }, [peer]);

  if (!peer) return null;

  const applyPreset = (level: ConnectAccessLevel) => {
    setAccessLevel(level);
    if (level === 'read_only') setSelected([...CONNECT_READ_ONLY_SCOPES]);
    else if (level === 'full_admin') setSelected([...CONNECT_FULL_ADMIN_SCOPES]);
  };

  const toggle = (scope: ConnectScope) => {
    setAccessLevel('custom');
    setSelected((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));
  };

  return (
    <Sheet
      visible={Boolean(peer)}
      title={t('Request Permissions')}
      subtitle={peer.displayName}
      onClose={onClose}
      footer={
        <View style={styles.footerRow}>
          <Button label={t('Cancel')} variant="secondary" onPress={onClose} />
          <Button
            label={createMut.isPending ? t('Sending…') : t('Send Request ({count})', { count: selected.length })}
            loading={createMut.isPending}
            disabled={selected.length === 0}
            onPress={() =>
              void createMut
                .mutateAsync({
                  peerId: peer.id,
                  accessLevel,
                  requestedScopes: selected,
                  reason: reason.trim() || undefined,
                })
                .then(onClose)
            }
          />
        </View>
      }
    >
      <View style={styles.stack}>
        {createMut.error instanceof Error ? (
          <Text style={styles.err}>{createMut.error.message}</Text>
        ) : null}

        <Text style={styles.sectionTitle}>{t('Access Level')}</Text>
        <View style={styles.presetRow}>
          {(
            [
              ['read_only', t('Read-Only')],
              ['custom', t('Custom')],
              ['full_admin', t('Full Admin')],
            ] as [ConnectAccessLevel, string][]
          ).map(([lvl, lbl]) => (
            <Pressable
              key={lvl}
              onPress={() => applyPreset(lvl)}
              style={[styles.pill, accessLevel === lvl && styles.pillActive]}
            >
              <Text style={[styles.pillText, accessLevel === lvl && styles.pillTextActive]}>
                {lbl}
              </Text>
            </Pressable>
          ))}
        </View>

        <TextField
          label={t('Reason (optional)')}
          value={reason}
          onChangeText={setReason}
          placeholder={t('e.g., Manage containers and restart services')}
        />

        {Array.from(new Set(CONNECT_SCOPE_CATALOG.map((c) => c.group))).map((group) => (
          <View key={group} style={styles.group}>
            <Text style={styles.groupTitle}>{t(group)}</Text>
            {CONNECT_SCOPE_CATALOG.filter((c) => c.group === group).map((item) => (
              <Switch
                key={item.scope}
                label={t(item.label)}
                description={item.scope}
                value={selected.includes(item.scope)}
                onValueChange={() => toggle(item.scope)}
              />
            ))}
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  footerRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
  err: { color: colors.red, fontSize: 12 },
  sectionTitle: { color: colors.white, fontSize: 13, fontWeight: '700' },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  pill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  pillActive: { borderColor: colors.brand, backgroundColor: colors.navPill },
  pillText: { color: colors.ink2, fontSize: 12 },
  pillTextActive: { color: colors.white, fontWeight: '700' },
  group: { gap: spacing.xs },
  groupTitle: { color: colors.brand2, fontSize: 11.5, fontWeight: '700', textTransform: 'uppercase' },
});
