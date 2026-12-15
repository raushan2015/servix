// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Logo } from '@/components/logo';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { ApiError } from '@/lib/api';
import { verifyTwoFactor } from '@/lib/auth';
import { t } from '@/lib/i18n';
import type { SavedServer } from '@/lib/servers';
import { colors, spacing } from '@/lib/theme';

export interface TwoFactorViewProps {
  server: SavedServer;
  onVerified: () => void;
  onCancel: () => void;
}

/**
 * Second sign-in step for accounts with two-factor authentication (TOTP code or backup code, §3).
 * Matches `apps/web/src/features/auth/components/two-factor-step.tsx`.
 */
export function TwoFactorView({ server, onVerified, onCancel }: TwoFactorViewProps) {
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState('');
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    const cleaned = code.replace(/\s/g, '');
    if (!cleaned) {
      setError(backup ? t('Enter a backup code') : t('Enter the 6-digit code'));
      return;
    }

    setPending(true);
    try {
      await verifyTwoFactor(server.id, {
        code: cleaned,
        backup,
        trustDevice: trust,
      });
      onVerified();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : backup
            ? t('That backup code is not valid (each works once).')
            : t('That code is not valid — check the time on your phone.'),
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.logoWrap}>
        <Logo size="lg" />
      </View>

      <Card style={styles.card}>
        <Text style={styles.heading}>{t('Two-factor authentication')}</Text>
        <Text style={styles.subheading}>
          {backup
            ? t('Enter one of your backup codes. Each code works once.')
            : t('Enter the 6-digit code from your authenticator app.')}
        </Text>

        <View style={styles.form}>
          <TextField
            label={backup ? t('Backup code') : t('Authentication code')}
            placeholder={backup ? t('Backup code') : '123 456'}
            value={code}
            onChangeText={setCode}
            keyboardType={backup ? 'default' : 'number-pad'}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={backup ? 24 : 7}
            error={error}
            onSubmitEditing={() => void handleSubmit()}
          />

          <Switch
            label={t('Trust this device for 30 days')}
            value={trust}
            onValueChange={setTrust}
          />

          <Button
            label={pending ? t('Checking…') : t('Verify')}
            loading={pending}
            onPress={() => void handleSubmit()}
          />

          <View style={styles.linksRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setBackup((b) => !b);
                setCode('');
                setError(null);
              }}
            >
              <Text style={styles.linkText}>
                {backup ? t('Use the authenticator app') : t('Use a backup code')}
              </Text>
            </Pressable>

            <Pressable accessibilityRole="button" onPress={onCancel}>
              <Text style={styles.backText}>{t('Back to sign in')}</Text>
            </Pressable>
          </View>
        </View>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.xl,
  },
  logoWrap: {
    alignItems: 'center',
  },
  card: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  heading: {
    color: colors.white,
    fontSize: 20,
    fontWeight: '700',
  },
  subheading: {
    color: colors.ink2,
    fontSize: 14,
    lineHeight: 20,
  },
  form: {
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  linksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  linkText: {
    color: colors.link,
    fontSize: 14,
    fontWeight: '600',
  },
  backText: {
    color: colors.ink2,
    fontSize: 14,
  },
});
