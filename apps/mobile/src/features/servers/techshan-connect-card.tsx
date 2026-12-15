// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Cloud, RefreshCw } from 'lucide-react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import {
  TECHSHAN_DEFAULT_URL,
  signInTechshan,
  signOutTechshan,
  syncTechshanServers,
  useTechshanAccount,
  verifyTechshanTwoFactor,
  type TechshanSyncResult,
} from '@/lib/techshan';
import { colors, radii, spacing } from '@/lib/theme';

export interface TechshanConnectCardProps {
  onSynced?: (result: TechshanSyncResult) => void;
  compact?: boolean;
}

/** Sign in with techshan.app on Mobile to automatically import every linked Servix server. */
export function TechshanConnectCard({ onSynced, compact = false }: TechshanConnectCardProps) {
  const account = useTechshanAccount();
  const [expanded, setExpanded] = useState(!compact);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [challengeBaseUrl, setChallengeBaseUrl] = useState<string | undefined>(undefined);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reportSync = (sync: TechshanSyncResult) => {
    if (sync.imported.length > 0) {
      setNotice(
        sync.imported.length === 1
          ? t('Synced 1 server from techshan.app.')
          : t('Synced {count} servers from techshan.app.', { count: sync.imported.length }),
      );
    } else if (sync.totalRemote > 0) {
      setNotice(
        t('No servers had a panel address saved yet. Open Servix in a browser and connect it under Settings › About & License.'),
      );
    } else {
      setNotice(
        t('Signed in to techshan.app. No linked servers were found in this account yet.'),
      );
    }
    onSynced?.(sync);
  };

  const handleSignIn = async () => {
    if (!email.trim() || !password) {
      setError(t('Enter your techshan.app email and password.'));
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await signInTechshan({ email, password });
      if (res.status === 'two_factor') {
        setChallengeToken(res.token);
        setChallengeBaseUrl(res.baseUrl);
        return;
      }
      setPassword('');
      reportSync(res.sync);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not sign in to techshan.app.'));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyTwoFactor = async () => {
    if (!challengeToken || !code.trim()) {
      setError(t('Enter the 6-digit authenticator code.'));
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await verifyTechshanTwoFactor({
        token: challengeToken,
        code,
        baseUrl: challengeBaseUrl,
      });
      setChallengeToken(null);
      setCode('');
      setPassword('');
      reportSync(res.sync);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Verification code was not accepted.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const sync = await syncTechshanServers();
      reportSync(sync);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not sync servers from techshan.app.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await signOutTechshan();
    } finally {
      setBusy(false);
    }
  };

  if (account) {
    return (
      <Card style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.row}>
            <Cloud size={18} color={colors.brand2} />
            <View style={styles.meta}>
              <Text style={styles.title}>{t('techshan.app Account')}</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {(() => {
                  const rawName = (account.user.firstName || account.user.name || '').trim();
                  const firstName =
                    rawName && rawName.toLowerCase() !== account.user.email.trim().toLowerCase()
                      ? rawName.split(/\s+/)[0] || ''
                      : '';
                  return firstName ? `${account.user.email} (${firstName})` : account.user.email;
                })()}
              </Text>
            </View>
          </View>
          <View style={styles.actions}>
            <Button
              label={t('Sync')}
              variant="secondary"
              size="sm"
              loading={busy}
              icon={<RefreshCw size={13} color={colors.ink} />}
              onPress={() => void handleSyncNow()}
            />
            <Button
              label={t('Sign out')}
              variant="ghost"
              size="sm"
              disabled={busy}
              onPress={() => void handleSignOut()}
            />
          </View>
        </View>
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </Card>
    );
  }

  const register = (
    <Button
      label={t('Create Account')}
      variant="secondary"
      disabled={busy}
      onPress={() => {
        void WebBrowser.openBrowserAsync(`${TECHSHAN_DEFAULT_URL}/register`).catch(() => {
          setExpanded(true);
          setError(t('Could not open techshan.app'));
        });
      }}
    />
  );

  if (compact && !expanded) {
    return (
      <View style={styles.compactWrap}>
        <Button
          label={t('Sign in with techshan.app')}
          variant="secondary"
          icon={<Cloud size={15} color={colors.brand2} />}
          onPress={() => setExpanded(true)}
        />
        {register}
        <Text style={styles.hint}>
          {t('Optional')} · {t('Automatically import servers linked from your web panel.')}
        </Text>
      </View>
    );
  }

  return (
    <Card style={styles.card}>
      <View style={styles.rowBetween}>
        <View style={styles.row}>
          <Cloud size={18} color={colors.brand2} />
          <Text style={styles.title}>{t('Sign in with techshan.app')}</Text>
        </View>
        {compact ? (
          <Pressable onPress={() => setExpanded(false)} accessibilityRole="button">
            <Text style={styles.link}>{t('Hide')}</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.subtitle}>
        {t('Load every Servix panel you linked on the web, then sign into each server locally.')}
      </Text>

      {challengeToken ? (
        <View style={styles.form}>
          <TextField
            label={t('Authenticator code')}
            value={code}
            onChangeText={(v) => {
              setCode(v);
              setError(null);
            }}
            placeholder="123456"
            keyboardType="number-pad"
            maxLength={12}
            error={error}
            editable={!busy}
          />
          <Button label={t('Verify & Sync')} loading={busy} onPress={() => void handleVerifyTwoFactor()} />
          <Button
            label={t('Back')}
            variant="ghost"
            size="sm"
            disabled={busy}
            onPress={() => {
              setChallengeToken(null);
              setCode('');
              setError(null);
            }}
          />
        </View>
      ) : (
        <View style={styles.form}>
          <TextField
            label={t('Email')}
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              setError(null);
            }}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            webName="techshan_email"
            webAutoComplete="email"
            editable={!busy}
          />
          <TextField
            label={t('Password')}
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              setError(null);
            }}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            webName="techshan_password"
            webAutoComplete="current-password"
            error={error}
            editable={!busy}
          />
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
          <Button label={t('Sign in & Sync Servers')} loading={busy} onPress={() => void handleSignIn()} />
          {register}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  compactWrap: {
    gap: spacing.xs,
  },
  card: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '600',
  },
  subtitle: {
    color: colors.ink2,
    fontSize: 13,
    lineHeight: 18,
  },
  hint: {
    color: colors.muted,
    fontSize: 12,
    textAlign: 'center',
  },
  form: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  link: {
    color: colors.link,
    fontSize: 13,
    fontWeight: '600',
  },
  notice: {
    color: colors.brand2,
    backgroundColor: colors.panel2,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    fontSize: 12,
    lineHeight: 17,
  },
  error: {
    color: colors.red,
    fontSize: 12,
  },
});
