// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Lock, Plus, Scale, Server, Smartphone } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { AppHeader } from '@/components/app-header';
import { Card } from '@/components/card';
import { Section } from '@/components/section';
import { ListRow } from '@/components/list-row';
import { Switch } from '@/components/switch';
import { Button } from '@/components/button';
import { ConfirmSheet } from '@/components/confirm-sheet';
import {
  isBiometricAvailable,
  useAppLockSettings,
  type AppLockTimeoutMs,
} from '@/lib/app-lock';
import {
  removeServerRecord,
  setActiveServerId,
  useSavedServers,
  type SavedServer,
} from '@/lib/servers';
import { clearServerQueries } from '@/lib/query-cache';
import { useCurrentServer } from '@/features/servers/server-context';
import { t, tk } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

const TIMEOUT_OPTIONS: readonly { ms: AppLockTimeoutMs; label: string }[] = [
  { ms: 0, label: tk('Immediately') },
  { ms: 60_000, label: tk('1 minute') },
  { ms: 300_000, label: tk('5 minutes') },
  { ms: 900_000, label: tk('15 minutes') },
];

export function AppSettingsView() {
  const router = useRouter();
  const qc = useQueryClient();
  const { server: currentServer } = useCurrentServer();
  const { servers } = useSavedServers();
  const [settings, updateAppLock] = useAppLockSettings();

  const [serverToRemove, setServerToRemove] = useState<SavedServer | null>(null);
  const [removing, setRemoving] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);
  const [biometricAvailable, setBiometricAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    void isBiometricAvailable().then((avail) => {
      if (active) setBiometricAvailable(avail);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleLock = async (enabled: boolean) => {
    setLockError(null);
    if (enabled) {
      const available = await isBiometricAvailable();
      setBiometricAvailable(available);
      if (!available) {
        setLockError(
          t('Biometric or device passcode authentication is not available on this device or browser.'),
        );
        return;
      }
    }
    updateAppLock({ enabled });
  };

  const handleConfirmRemove = async () => {
    if (!serverToRemove) return;
    setRemoving(true);
    try {
      await clearServerQueries(qc, serverToRemove.id);
      await removeServerRecord(serverToRemove.id);
      setServerToRemove(null);
      if (currentServer.id === serverToRemove.id) {
        router.replace('/');
      }
    } finally {
      setRemoving(false);
    }
  };

  const effectiveEnabled = biometricAvailable === false ? false : settings.enabled;

  return (
    <View style={styles.screen}>
      <AppHeader activeNav="app-settings" title={t('App settings')} subtitle={currentServer.name} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('App settings')}</Text>
        <Text style={styles.subtitle}>{t('Security, connected servers, and app information')}</Text>
      </View>

      <Section title={t('App Lock')}>
        <Card style={styles.lockCard}>
          <View style={styles.lockHeader}>
            <View style={styles.lockTitleWrap}>
              <View style={styles.lockIcon}>
                <Lock size={18} color={colors.brand2} />
              </View>
              <View style={styles.lockLabels}>
                <Text style={styles.lockTitle}>{t('Biometric & Passcode Lock')}</Text>
                <Text style={styles.lockSubtitle}>
                  {t('Require Face ID, Touch ID, or device passcode when returning to Servix.')}
                </Text>
              </View>
            </View>
            <Switch
              label={t('App lock')}
              value={effectiveEnabled}
              disabled={biometricAvailable === false}
              onValueChange={(next) => void handleToggleLock(next)}
            />
          </View>

          {biometricAvailable === false ? (
            <Text style={styles.unavailableText}>
              {t('App lock requires a device with biometrics or a screen passcode enrolled (not available in this browser).')}
            </Text>
          ) : null}

          {lockError ? <Text style={styles.errorText}>{lockError}</Text> : null}

          {effectiveEnabled ? (
            <View style={styles.timeoutGroup}>
              <Text style={styles.timeoutHeading}>{t('Require authentication')}</Text>
              <View style={styles.timeoutRow}>
                {TIMEOUT_OPTIONS.map((opt) => {
                  const selected = settings.timeoutMs === opt.ms;
                  return (
                    <Pressable
                      key={opt.ms}
                      onPress={() => updateAppLock({ timeoutMs: opt.ms })}
                      style={[styles.timeoutPill, selected && styles.timeoutPillActive]}
                    >
                      <Text style={[styles.timeoutText, selected && styles.timeoutTextActive]}>
                        {t(opt.label)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </Card>
      </Section>

      <Section
        title={t('Saved Servers')}
        action={
          <Button
            label={t('Add server')}
            size="sm"
            variant="secondary"
            icon={<Plus size={14} color={colors.ink} />}
            onPress={() => router.push('/add-server')}
          />
        }
      >
        <Card padded={false} style={styles.listCard}>
          {servers.map((srv, idx) => (
            <ListRow
              key={srv.id}
              title={srv.name}
              subtitle={`${srv.address} · ${srv.version}`}
              borderBottom={idx < servers.length - 1}
              leading={
                <Server
                  size={18}
                  color={srv.id === currentServer.id ? colors.green : colors.muted}
                />
              }
              onPress={() => {
                setActiveServerId(srv.id);
                router.replace(`/${srv.id}/(tabs)`);
              }}
              trailing={
                <Button
                  label={t('Remove')}
                  size="sm"
                  variant="ghost"
                  onPress={() => setServerToRemove(srv)}
                />
              }
            />
          ))}
        </Card>
      </Section>

      <Section title={t('About')}>
        <Card padded={false} style={styles.listCard}>
          <ListRow
            title={t('Servix Mobile')}
            subtitle="v1.0.0 (Expo SDK 58)"
            leading={<Smartphone size={18} color={colors.brand2} />}
            borderBottom
          />
          <ListRow
            title={t('Connected Panel')}
            subtitle={`${currentServer.name} · ${currentServer.version}`}
            leading={<Server size={18} color={colors.green} />}
            borderBottom
          />
          <ListRow
            title={t('License')}
            subtitle={t('AGPL-3.0-only · Free & Open Source')}
            leading={<Scale size={18} color={colors.brand2} />}
          />
        </Card>
      </Section>

      <ConfirmSheet
        visible={Boolean(serverToRemove)}
        onCancel={() => setServerToRemove(null)}
        onConfirm={() => void handleConfirmRemove()}
        title={t('Remove server?')}
        message={
          serverToRemove ? `${serverToRemove.name} (${serverToRemove.address})` : ''
        }
        confirmLabel={t('Remove')}
        danger
        loading={removing}
      />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: 36,
  },
  header: {
    gap: 2,
  },
  title: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 22,
  },
  subtitle: {
    color: colors.ink2,
    fontSize: 13,
  },
  lockCard: {
    gap: spacing.md,
  },
  lockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  lockTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  lockIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.navPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockLabels: {
    flex: 1,
    gap: 2,
  },
  lockTitle: {
    color: colors.ink,
    fontWeight: '600',
    fontSize: 15,
  },
  lockSubtitle: {
    color: colors.ink2,
    fontSize: 12,
    lineHeight: 16,
  },
  errorText: {
    color: colors.red,
    fontSize: 12,
  },
  unavailableText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16,
  },
  timeoutGroup: {
    gap: spacing.sm,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  timeoutHeading: {
    color: colors.muted,
    fontWeight: '500',
    fontSize: 12,
  },
  timeoutRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  timeoutPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel2,
  },
  timeoutPillActive: {
    borderColor: colors.brand,
    backgroundColor: colors.navActive,
  },
  timeoutText: {
    color: colors.muted,
    fontWeight: '500',
    fontSize: 12,
  },
  timeoutTextActive: {
    color: colors.white,
    fontWeight: '600',
  },
  listCard: {
    overflow: 'hidden',
  },
});
