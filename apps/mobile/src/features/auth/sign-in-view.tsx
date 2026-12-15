// Author: RAUSHAN KUMAR CHAUDHARY
import { loginSchema } from '@servix/validation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Logo } from '@/components/logo';
import { StatusPill } from '@/components/status-pill';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { parseServerAddress } from '@/lib/address';
import { ApiError } from '@/lib/api';
import { signInWithEmail } from '@/lib/auth';
import { t } from '@/lib/i18n';
import {
  deleteServerCredentials,
  getServerCredentials,
  setServerCredentials,
  type SavedServer,
} from '@/lib/servers';
import { colors, radii, spacing } from '@/lib/theme';

export interface SignInViewProps {
  server: SavedServer;
  onSignedIn: () => void;
  onTwoFactorRequired: () => void;
  onChangeServer: () => void;
}

/**
 * Sign-in screen for a specific Servix server (MOBILE-SYSTEM-DESIGN §2.1, §3).
 * Shows the server's address at the top with "Change" to go back.
 * Saves login credentials when "Remember me" is enabled so signing back in after logout takes one tap.
 */
function looksLikeServerUrl(raw: string, serverAddress: string): boolean {
  const v = raw.trim();
  if (!v) return false;
  if (/^https?:\/\//i.test(v)) return true;
  if (serverAddress && v.toLowerCase() === serverAddress.trim().toLowerCase()) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}(?::\d{1,5})?$/.test(v)) return true;
  return false;
}

export function SignInView({
  server,
  onSignedIn,
  onTwoFactorRequired,
  onChangeServer,
}: SignInViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [hasSavedCredentials, setHasSavedCredentials] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedValidEmailRef = useRef<string>('');

  const handleEmailChange = useCallback(
    (next: string) => {
      if (looksLikeServerUrl(next, server.address)) {
        const fallback = savedValidEmailRef.current || '';
        setEmail(fallback);
        if (Platform.OS === 'web' && typeof document !== 'undefined') {
          const el = document.getElementById('servix-login-email') as HTMLInputElement | null;
          if (el && el.value !== fallback) {
            el.value = fallback;
          }
        }
        return;
      }
      setEmail(next);
    },
    [server.address],
  );

  useEffect(() => {
    let cancelled = false;
    void getServerCredentials(server.id).then((saved) => {
      if (cancelled || !saved) return;
      const savedEmail = saved.email.trim();
      const isMalformedUrl = looksLikeServerUrl(savedEmail, server.address);
      if (isMalformedUrl) {
        void deleteServerCredentials(server.id);
        return;
      }
      if (savedEmail) {
        savedValidEmailRef.current = savedEmail;
        setEmail((prev) => (prev && !looksLikeServerUrl(prev, server.address) ? prev : savedEmail));
      }
      if (saved.password) {
        setPassword((prev) => prev || saved.password);
      }
      if (savedEmail) {
        setHasSavedCredentials(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [server.id, server.address]);

  // Guard against browser password managers autofilling a stale saved server URL into the email field on Web.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const scrubIfUrl = () => {
      const el = document.getElementById('servix-login-email') as HTMLInputElement | null;
      if (!el) return;
      if (looksLikeServerUrl(el.value, server.address)) {
        const fallback = savedValidEmailRef.current || '';
        el.value = fallback;
        setEmail(fallback);
      }
    };
    const timers = [50, 200, 500, 1000].map((ms) => setTimeout(scrubIfUrl, ms));
    const el = document.getElementById('servix-login-email') as HTMLInputElement | null;
    el?.addEventListener('input', scrubIfUrl);
    el?.addEventListener('change', scrubIfUrl);
    el?.addEventListener('animationstart', scrubIfUrl);
    return () => {
      for (const id of timers) clearTimeout(id);
      el?.removeEventListener('input', scrubIfUrl);
      el?.removeEventListener('change', scrubIfUrl);
      el?.removeEventListener('animationstart', scrubIfUrl);
    };
  }, [server.address]);

  const parsedAddr = parseServerAddress(server.address);
  const hasSso = Boolean(server.sso?.google || server.sso?.microsoft || server.sso?.github);

  const handleClearSavedCredentials = async () => {
    await deleteServerCredentials(server.id);
    setHasSavedCredentials(false);
    setEmail('');
    setPassword('');
  };

  const handleSignIn = async () => {
    setError(null);
    const parsed = loginSchema.safeParse({ email: email.trim(), password, rememberMe });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? t('Check your details'));
      return;
    }

    setPending(true);
    try {
      const result = await signInWithEmail(server.id, parsed.data);
      if (rememberMe) {
        await setServerCredentials(server.id, {
          email: parsed.data.email,
          password: parsed.data.password,
        });
        setHasSavedCredentials(true);
      } else {
        await deleteServerCredentials(server.id);
        setHasSavedCredentials(false);
      }
      if (result.status === 'two_factor') {
        onTwoFactorRequired();
        return;
      }
      onSignedIn();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Invalid email or password.'));
    } finally {
      setPending(false);
    }
  };

  const formFields = (
    <View style={styles.form}>
      <TextField
        label={t('Email address')}
        placeholder={t('Email address')}
        value={email}
        onChangeText={handleEmailChange}
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        nativeID="servix-login-email"
        webName="email"
        webType="email"
        webAutoComplete="email"
      />

      <TextField
        label={t('Password')}
        placeholder={t('Password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!showPassword}
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        nativeID="servix-login-password"
        webName="password"
        webAutoComplete="current-password"
        trailing={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showPassword ? t('Hide password') : t('Show password')}
            onPress={() => setShowPassword((s) => !s)}
          >
            <Text style={styles.toggleText}>{showPassword ? t('Hide') : t('Show')}</Text>
          </Pressable>
        }
        onSubmitEditing={() => void handleSignIn()}
      />

      <Switch
        label={t('Remember me')}
        description={t('Save login credentials on this device for quick sign-in after logout.')}
        value={rememberMe}
        onValueChange={setRememberMe}
      />

      {hasSavedCredentials ? (
        <View style={styles.savedRow}>
          <Text style={styles.savedText}>{t('Saved credentials filled in')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleClearSavedCredentials()}
          >
            <Text style={styles.clearLink}>{t('Clear')}</Text>
          </Pressable>
        </View>
      ) : null}

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      <Button
        label={pending ? t('Signing in…') : t('Sign In')}
        loading={pending}
        onPress={() => void handleSignIn()}
      />
    </View>
  );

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
        <View style={styles.serverBar}>
          <View style={styles.serverInfo}>
            <Text style={styles.serverName} numberOfLines={1}>
              {server.name}
            </Text>
            <Text style={styles.serverAddress} numberOfLines={1}>
              {server.address}
            </Text>
          </View>
          <Pressable accessibilityRole="button" onPress={onChangeServer}>
            <Text style={styles.changeLink}>{t('Change')}</Text>
          </Pressable>
        </View>

        {parsedAddr?.security === 'http-private' ? (
          <View style={styles.pillRow}>
            <StatusPill label={t('Not encrypted (home network)')} tone="warning" />
          </View>
        ) : parsedAddr?.security === 'http-public' ? (
          <View accessibilityRole="alert" style={styles.warnBanner}>
            <Text style={styles.warnText}>
              {t('This page is not encrypted: your password travels over the internet in clear text. Turn HTTPS on first — on the server: sudo servix https <domain>')}
            </Text>
          </View>
        ) : null}

        <Text style={styles.heading}>{t('Welcome Back')}</Text>
        <Text style={styles.subheading}>{t('Sign in to Servix to manage your server.')}</Text>

        {Platform.OS === 'web'
          ? React.createElement(
              'form',
              {
                autoComplete: 'on',
                noValidate: true,
                onSubmit: (e: { preventDefault: () => void }) => {
                  e.preventDefault();
                  void handleSignIn();
                },
              },
              formFields,
            )
          : formFields}

        {hasSso ? (
          <Text style={styles.ssoNote}>
            {t('This server also offers SSO: sign in with a password here, or use the browser.')}
          </Text>
        ) : null}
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
  serverBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.panel2,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  serverInfo: {
    flex: 1,
  },
  serverName: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  serverAddress: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 1,
  },
  changeLink: {
    color: colors.link,
    fontSize: 14,
    fontWeight: '600',
  },
  pillRow: {
    alignSelf: 'flex-start',
  },
  warnBanner: {
    backgroundColor: colors.panel2,
    borderColor: colors.amber,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  warnText: {
    color: colors.amber,
    fontSize: 13,
    lineHeight: 18,
  },
  heading: {
    color: colors.white,
    fontSize: 22,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  subheading: {
    color: colors.ink2,
    fontSize: 14,
  },
  form: {
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  toggleText: {
    color: colors.link,
    fontSize: 13,
    fontWeight: '600',
  },
  error: {
    color: colors.red,
    fontSize: 13,
  },
  ssoNote: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  savedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.panel2,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  savedText: {
    color: colors.green,
    fontSize: 12,
    fontWeight: '600',
  },
  clearLink: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
});
