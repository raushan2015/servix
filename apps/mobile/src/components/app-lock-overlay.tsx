// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus, StyleSheet, Text, View } from 'react-native';
import {
  getAppLockSettings,
  isBiometricAvailable,
  promptBiometricUnlock,
  shouldLockAfterBackground,
} from '@/lib/app-lock';
import { t } from '@/lib/i18n';
import { getServers } from '@/lib/servers';
import { colors, spacing } from '@/lib/theme';
import { Button } from './button';
import { Logo } from './logo';

/**
 * Covers the screen in the app switcher when backgrounded or inactive, and locks the app with
 * Face ID / Touch ID / fingerprint after the configured time away (MOBILE-SYSTEM-DESIGN §11).
 */
export function AppLockOverlay() {
  const [covered, setCovered] = useState(false);
  const [locked, setLocked] = useState(false);
  const backgroundedAtRef = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    const ok = await promptBiometricUnlock(t('Unlock Servix'));
    if (ok) {
      setLocked(false);
      backgroundedAtRef.current = null;
    }
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'inactive' || next === 'background') {
        setCovered(true);
        if (next === 'background' && backgroundedAtRef.current === null) {
          backgroundedAtRef.current = Date.now();
        }
      } else if (next === 'active') {
        setCovered(false);
        const settings = getAppLockSettings();
        const hasServers = getServers().length > 0;
        if (hasServers && shouldLockAfterBackground(backgroundedAtRef.current, Date.now(), settings)) {
          void isBiometricAvailable().then((available) => {
            if (available) {
              setLocked(true);
              void unlock();
            }
          });
        }
        backgroundedAtRef.current = null;
      }
    });
    return () => sub.remove();
  }, [unlock]);

  if (!covered && !locked) return null;

  return (
    <View testID="app-lock-overlay" style={styles.overlay}>
      <Logo size="lg" />
      {locked ? (
        <View style={styles.lockBox}>
          <Text style={styles.title}>{t('Servix is locked')}</Text>
          <Text style={styles.subtitle}>{t('Authenticate with Face ID or fingerprint to continue.')}</Text>
          <Button label={t('Unlock')} onPress={() => void unlock()} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.app,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    zIndex: 999,
  },
  lockBox: {
    marginTop: spacing.xxl,
    alignItems: 'center',
    gap: spacing.md,
  },
  title: {
    color: colors.white,
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.ink2,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
});
