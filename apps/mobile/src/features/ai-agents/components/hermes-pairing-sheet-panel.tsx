// Author: RAUSHAN KUMAR CHAUDHARY
import type { HermesPairingApproved, HermesPairingPending, HermesPlatformInfo } from '@servix/types';
import { Check, ShieldCheck, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export interface HermesPairingSheetPanelProps {
  platforms: HermesPlatformInfo[];
  pending: HermesPairingPending[];
  approved: HermesPairingApproved[];
  approving: boolean;
  revoking: boolean;
  onApprove: (platform: string, code: string) => Promise<void>;
  onRevoke: (platform: string, userId: string) => Promise<void>;
}

/** Mobile panel for approving DM pairing codes and revoking approved messaging users. */
export function HermesPairingSheetPanel({
  platforms,
  pending,
  approved,
  approving,
  revoking,
  onApprove,
  onRevoke,
}: HermesPairingSheetPanelProps) {
  const [platform, setPlatform] = useState(() => platforms[0]?.id ?? 'telegram');
  const [code, setCode] = useState('');

  return (
    <View style={styles.stack}>
      <Card style={styles.notice}>
        <ShieldCheck size={16} color="#6ee7b7" />
        <Text style={styles.noticeText}>
          {t('Unknown users receive a one-time pairing code unless they are on the platform allowlist. Approved users run inside the isolated servix-hermes runtime.')}
        </Text>
      </Card>

      <Card style={styles.formCard}>
        <Text style={styles.heading}>{t('Approve pairing code')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {platforms.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => setPlatform(p.id)}
              style={[styles.chip, platform === p.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, platform === p.id && styles.chipTextActive]}>{p.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <TextField
          label={t('Pairing code or request ID')}
          value={code}
          onChangeText={(txt) => setCode(txt.toUpperCase())}
          placeholder="ABCD2345"
          autoCapitalize="characters"
        />
        <Button
          label={t('Approve user')}
          size="sm"
          loading={approving}
          disabled={!code.trim()}
          icon={<Check size={13} color={colors.white} />}
          onPress={async () => {
            if (!code.trim()) return;
            await onApprove(platform, code.trim());
            setCode('');
          }}
        />
      </Card>

      <Card padded={false}>
        <View style={styles.listHead}>
          <Text style={styles.heading}>{t('Pending requests ({count})', { count: pending.length })}</Text>
        </View>
        {pending.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.muted}>{t('No pending pairing requests.')}</Text>
          </View>
        ) : (
          pending.map((item, idx) => {
            const target = item.requestId || item.code;
            const identity = item.senderName && item.senderName !== item.userId ? `${item.senderName} (${item.userId})` : item.userId;
            return (
              <ListRow
                key={`${item.platform}:${target || item.userId}`}
                title={`${item.platform} · ${target}`}
                subtitle={item.createdAt ? `${identity} · ${item.createdAt}` : identity}
                borderBottom={idx < pending.length - 1}
                trailing={
                  <Button
                    label={t('Approve')}
                    size="sm"
                    loading={approving}
                    disabled={!target}
                    onPress={() => void onApprove(item.platform, target)}
                  />
                }
              />
            );
          })
        )}
      </Card>

      <Card padded={false}>
        <View style={styles.listHead}>
          <Text style={styles.heading}>{t('Paired users ({count})', { count: approved.length })}</Text>
        </View>
        {approved.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.muted}>{t('No paired users yet.')}</Text>
          </View>
        ) : (
          approved.map((item, idx) => (
            <ListRow
              key={`${item.platform}:${item.userId}`}
              title={`${item.platform} · ${item.userId}`}
              subtitle={item.senderName ?? undefined}
              borderBottom={idx < approved.length - 1}
              trailing={
                <Button
                  label={t('Revoke')}
                  size="sm"
                  variant="danger"
                  loading={revoking}
                  icon={<Trash2 size={12} color={colors.white} />}
                  onPress={() => void onRevoke(item.platform, item.userId)}
                />
              }
            />
          ))
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  notice: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderColor: 'rgba(52,211,153,0.3)', backgroundColor: 'rgba(16,185,129,0.06)' },
  noticeText: { flex: 1, color: colors.ink2, fontSize: 12, lineHeight: 17 },
  formCard: { padding: spacing.md, gap: spacing.sm },
  heading: { color: colors.white, fontSize: 14, fontWeight: '700' },
  chips: { gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.panel2 },
  chipActive: { borderColor: colors.brand, backgroundColor: 'rgba(59,130,246,0.16)' },
  chipText: { color: colors.ink2, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.white },
  listHead: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xs },
  emptyWrap: { padding: spacing.md },
  muted: { color: colors.muted, fontSize: 12.5 },
});
