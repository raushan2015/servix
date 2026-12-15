// Author: RAUSHAN KUMAR CHAUDHARY
import type { HermesPlatformInfo } from '@servix/types';
import { Download, Play, RefreshCw, ScrollText, Square } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Sheet } from '@/components/sheet';
import { StatusPill, type StatusTone } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useHermesMessagingController } from '../use-hermes-messaging';
import { HermesPairingSheetPanel } from './hermes-pairing-sheet-panel';
import { HermesPlatformSheetEditor } from './hermes-platform-sheet-editor';

const badgeForState = (p: HermesPlatformInfo): { label: string; tone: StatusTone } => {
  switch (p.state) {
    case 'connected':
      return { label: t('Connected'), tone: 'success' };
    case 'pending_restart':
      return { label: t('Restart needed'), tone: 'warning' };
    case 'gateway_stopped':
      return { label: t('Ready (gateway off)'), tone: 'info' };
    case 'startup_failed':
    case 'fatal':
    case 'error':
      return { label: t('Error'), tone: 'danger' };
    case 'disabled':
      return { label: t('Disabled'), tone: 'neutral' };
    default:
      return { label: t('Not set up'), tone: 'neutral' };
  }
};

export interface HermesMessagingSheetProps {
  serverId: string;
  visible: boolean;
  onClose: () => void;
  onFeedback: (tone: 'ok' | 'error', text: string) => void;
}

/** Mobile sheet for setting up Hermes Messaging Gateway platforms, gateway lifecycle, logs, and DM pairing. */
export function HermesMessagingSheet({ serverId, visible, onClose, onFeedback }: HermesMessagingSheetProps) {
  const [tab, setTab] = useState<'platforms' | 'pairing'>('platforms');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('telegram');
  const [showLogs, setShowLogs] = useState(false);
  const [waPairingId, setWaPairingId] = useState<string | null>(null);

  const ctrl = useHermesMessagingController(serverId, visible, waPairingId);
  const data = ctrl.query.data;
  const gw = data?.gateway;
  const platforms = data?.platforms ?? [];

  const q = search.trim().toLowerCase();
  const sorted = [...platforms]
    .filter((p) => !q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q))
    .sort((a, b) => Number(b.enabled || b.configured) - Number(a.enabled || a.configured));
  const selected = platforms.find((p) => p.id === selectedId) ?? sorted[0] ?? null;

  const waData = ctrl.waQuery.data ?? (ctrl.startWa.data?.pairingId === waPairingId ? ctrl.startWa.data : undefined);

  return (
    <Sheet visible={visible} onClose={onClose} title={t('Hermes Messaging Gateway')}>
      <View style={styles.stack}>
        <Card style={styles.gwCard}>
          <View style={styles.gwHead}>
            <Text style={styles.gwTitle}>{t('Gateway daemon')}</Text>
            <StatusPill label={gw?.running ? t('Running') : t('Stopped')} tone={gw?.running ? 'success' : 'neutral'} />
          </View>
          {gw?.exitReason && !gw.running ? <Text style={styles.errText}>{gw.exitReason}</Text> : null}
          <View style={styles.rowActions}>
            {gw?.running ? (
              <>
                <Button
                  label={t('Restart')}
                  size="sm"
                  variant="secondary"
                  loading={ctrl.controlGateway.isPending}
                  icon={<RefreshCw size={13} color="#67e8f9" />}
                  onPress={() => ctrl.controlGateway.mutate({ action: 'restart' })}
                />
                <Button
                  label={t('Stop')}
                  size="sm"
                  variant="danger"
                  loading={ctrl.controlGateway.isPending}
                  icon={<Square size={12} color={colors.white} />}
                  onPress={() => ctrl.controlGateway.mutate({ action: 'stop' })}
                />
              </>
            ) : (
              <Button
                label={t('Start gateway')}
                size="sm"
                loading={ctrl.controlGateway.isPending}
                disabled={!data?.installed || data?.broken}
                icon={<Play size={13} color={colors.white} />}
                onPress={() => ctrl.controlGateway.mutate({ action: 'start' })}
              />
            )}
            <Button
              label={t('Logs')}
              size="sm"
              variant="secondary"
              icon={<ScrollText size={13} color={colors.ink} />}
              onPress={() => setShowLogs((v) => !v)}
            />
          </View>
          {showLogs ? (
            <View style={styles.logBox}>
              <Text style={styles.logText}>
                {gw?.logTail.length ? gw.logTail.join('\n') : t('No gateway logs recorded yet.')}
              </Text>
            </View>
          ) : null}
        </Card>

        <View style={styles.tabs}>
          <Pressable onPress={() => setTab('platforms')} style={[styles.tabBtn, tab === 'platforms' && styles.tabBtnActive]}>
            <Text style={[styles.tabText, tab === 'platforms' && styles.tabTextActive]}>
              {t('Platforms ({count})', { count: platforms.length })}
            </Text>
          </Pressable>
          <Pressable onPress={() => setTab('pairing')} style={[styles.tabBtn, tab === 'pairing' && styles.tabBtnActive]}>
            <Text style={[styles.tabText, tab === 'pairing' && styles.tabTextActive]}>
              {t('Pairing & access ({pending} pending)', { pending: data?.pendingPairings.length ?? 0 })}
            </Text>
          </Pressable>
        </View>

        {ctrl.query.isPending && !data ? (
          <Text style={styles.muted}>{t('Inspecting Hermes messaging gateway…')}</Text>
        ) : tab === 'pairing' ? (
          <HermesPairingSheetPanel
            platforms={platforms}
            pending={data?.pendingPairings ?? []}
            approved={data?.approvedPairings ?? []}
            approving={ctrl.approvePairing.isPending}
            revoking={ctrl.revokePairing.isPending}
            onApprove={async (platform, code) => {
              const res = await ctrl.approvePairing.mutateAsync({ platform, code });
              onFeedback(res.ok ? 'ok' : 'error', res.message);
            }}
            onRevoke={async (platform, userId) => {
              const res = await ctrl.revokePairing.mutateAsync({ platform, userId });
              onFeedback(res.ok ? 'ok' : 'error', res.message);
            }}
          />
        ) : (
          <View style={styles.stack}>
            <TextField value={search} onChangeText={setSearch} placeholder={t('Filter platforms…')} />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.platformRow}>
              {sorted.map((p) => {
                const st = badgeForState(p);
                const active = selected?.id === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setSelectedId(p.id)}
                    style={[styles.platChip, active && styles.platChipActive]}
                  >
                    <Text style={[styles.platName, active && styles.platNameActive]}>{p.name}</Text>
                    <StatusPill label={st.label} tone={st.tone} />
                  </Pressable>
                );
              })}
            </ScrollView>

            {selected ? (
              <HermesPlatformSheetEditor
                key={selected.id}
                platform={selected}
                gatewayRunning={!!gw?.running}
                saving={ctrl.updatePlatform.isPending}
                testing={ctrl.testPlatform.isPending}
                startingWa={ctrl.startWa.isPending}
                applyingWa={ctrl.applyWa.isPending}
                waPairingId={waPairingId}
                waStatus={waData}
                onSave={async (enabled, env, clearEnv, autoRestart) => {
                  await ctrl.updatePlatform.mutateAsync({ platform: selected.id, enabled, env, clearEnv, autoRestart });
                  onFeedback('ok', t('{name} settings saved.', { name: selected.name }));
                }}
                onTest={() => ctrl.testPlatform.mutateAsync(selected.id)}
                onStartWa={(mode, allowedUsers, resetSession) => {
                  ctrl.startWa.mutate(
                    { mode, allowedUsers, resetSession },
                    { onSuccess: (res) => setWaPairingId(res.pairingId) },
                  );
                }}
                onApplyWa={(mode, allowedUsers) => {
                  if (!waPairingId) return;
                  ctrl.applyWa.mutate(
                    { pairingId: waPairingId, mode, allowedUsers, autoStartGateway: true },
                    {
                      onSuccess: () => {
                        setWaPairingId(null);
                        onFeedback('ok', t('WhatsApp linked and saved.'));
                      },
                    },
                  );
                }}
                onCancelWa={() => {
                  if (!waPairingId) return;
                  const id = waPairingId;
                  setWaPairingId(null);
                  ctrl.cancelWa.mutate(id);
                }}
              />
            ) : null}

            {(data?.availableCatalog.length ?? 0) > 0 ? (
              <Card style={styles.gwCard}>
                <Text style={styles.gwTitle}>{t('More catalog adapters')}</Text>
                {data!.availableCatalog.map((item) => (
                  <View key={item.name} style={styles.catalogRow}>
                    <Text style={styles.catalogName}>{item.label || item.name}</Text>
                    <Button
                      label={t('Install')}
                      size="sm"
                      variant="secondary"
                      loading={ctrl.installCatalog.isPending}
                      icon={<Download size={12} color="#67e8f9" />}
                      onPress={() =>
                        ctrl.installCatalog.mutate(item.name, {
                          onSuccess: () => setSelectedId(item.name),
                        })
                      }
                    />
                  </View>
                ))}
              </Card>
            ) : null}
          </View>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  gwCard: { padding: spacing.md, gap: spacing.sm },
  gwHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  gwTitle: { color: colors.white, fontSize: 14, fontWeight: '700' },
  errText: { color: '#fecaca', fontSize: 12 },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  logBox: { backgroundColor: '#050d18', borderRadius: radii.sm, borderWidth: 1, borderColor: colors.line, padding: spacing.sm },
  logText: { color: colors.ink2, fontSize: 11, fontFamily: 'monospace' },
  tabs: { flexDirection: 'row', gap: spacing.xs },
  tabBtn: { flex: 1, paddingVertical: 8, paddingHorizontal: 10, borderRadius: radii.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.panel2, alignItems: 'center' },
  tabBtnActive: { borderColor: colors.brand, backgroundColor: colors.brandDeep },
  tabText: { color: colors.ink2, fontSize: 12.5, fontWeight: '600' },
  tabTextActive: { color: colors.white },
  muted: { color: colors.muted, fontSize: 13, textAlign: 'center', paddingVertical: spacing.md },
  platformRow: { gap: 8 },
  platChip: { padding: 10, borderRadius: radii.md, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.panel2, gap: 6, minWidth: 125 },
  platChipActive: { borderColor: '#22d3ee', backgroundColor: 'rgba(6,182,212,0.14)' },
  platName: { color: colors.ink2, fontSize: 13, fontWeight: '700' },
  platNameActive: { color: colors.white },
  catalogRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  catalogName: { color: colors.ink2, fontSize: 12.5 },
});
