// Author: RAUSHAN KUMAR CHAUDHARY
import * as WebBrowser from 'expo-web-browser';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Sparkles } from 'lucide-react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { Logo } from '@/components/logo';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import {
  flipAddressScheme,
  hasExplicitScheme,
  parseServerAddress,
  type ParsedServerAddress,
} from '@/lib/address';
import { PanelProbeError, probePanel } from '@/lib/auth';
import { activateDemoServer, isDemoAddressInput } from '@/lib/demo-mode';
import { t } from '@/lib/i18n';
import { upsertServer } from '@/lib/servers';
import { type TechshanSyncResult } from '@/lib/techshan';
import { colors, radii, spacing } from '@/lib/theme';
import { TechshanConnectCard } from './techshan-connect-card';

export interface AddServerViewProps {
  onServerReady: (serverId: string) => void;
  onDemoReady?: (serverId: string) => void;
  onSyncedMultiple?: () => void;
  onCancel?: () => void;
  initialAddress?: string;
}

/**
 * The first screen of the app (and Add server): asks for the server's address, as the Immich app does (§2.1).
 */
export function AddServerView({
  onServerReady,
  onDemoReady,
  onSyncedMultiple,
  onCancel,
  initialAddress = '',
}: AddServerViewProps) {
  const [addressInput, setAddressInput] = useState(initialAddress);
  const [nameInput, setNameInput] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [firstRunUrl, setFirstRunUrl] = useState<string | null>(null);
  const [publicHttpConfirm, setPublicHttpConfirm] = useState<ParsedServerAddress | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const parsedPreview = parseServerAddress(addressInput);

  const handleCancelProbe = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPending(false);
    setError(null);
  };

  const connectToAddress = async (parsed: ParsedServerAddress, allowPublicHttp = false) => {
    abortRef.current?.abort();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    abortRef.current = controller;
    setPending(true);
    setError(null);
    setFirstRunUrl(null);
    try {
      let resolved = parsed;
      let panel;
      try {
        panel = await probePanel(resolved.url, { signal: controller?.signal, timeoutMs: 10_000 });
      } catch (firstErr) {
        if (controller?.signal.aborted) {
          return;
        }
        if (
          firstErr instanceof PanelProbeError &&
          firstErr.kind === 'UNREACHABLE' &&
          !hasExplicitScheme(addressInput)
        ) {
          const alternate = flipAddressScheme(resolved);
          panel = await probePanel(alternate.url, { signal: controller?.signal, timeoutMs: 10_000 });
          resolved = alternate;
        } else {
          throw firstErr;
        }
      }
      if (controller?.signal.aborted) return;
      if (panel.firstRun) {
        setFirstRunUrl(resolved.url);
        return;
      }
      const saved = upsertServer({
        name: nameInput.trim() || resolved.host,
        address: resolved.url,
        version: panel.version,
        sso: panel.sso,
        allowPublicHttp,
      });
      onServerReady(saved.id);
    } catch (err) {
      if (controller?.signal.aborted) return;
      if (err instanceof PanelProbeError) {
        setError(err.message);
      } else {
        setError(t('This is not a Servix panel, or its Servix is older than this app. Update it with servix update.'));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setPending(false);
    }
  };

  const [demoLoading, setDemoLoading] = useState(false);

  const handleTryDemo = async () => {
    abortRef.current?.abort();
    setError(null);
    setFirstRunUrl(null);
    setDemoLoading(true);
    try {
      const demoId = await activateDemoServer();
      if (onDemoReady) {
        onDemoReady(demoId);
      } else {
        onServerReady(demoId);
      }
    } finally {
      setDemoLoading(false);
    }
  };

  const handleContinue = () => {
    setError(null);
    setFirstRunUrl(null);
    if (isDemoAddressInput(addressInput)) {
      void handleTryDemo();
      return;
    }
    const parsed = parseServerAddress(addressInput);
    if (!parsed) {
      setError(t('Enter a valid server address, such as http://192.168.1.10:3210 or https://panel.example.com.'));
      return;
    }
    if (parsed.security === 'http-public') {
      setPublicHttpConfirm(parsed);
      return;
    }
    void connectToAddress(parsed, false);
  };

  const serverFormFields = (
    <View style={styles.form}>
      <TextField
        label={t('Server address')}
        placeholder="http://192.168.1.10:3210"
        value={addressInput}
        onChangeText={(v) => {
          setAddressInput(v);
          setError(null);
          setFirstRunUrl(null);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        textContentType="none"
        keyboardType="url"
        nativeID="servix-server-address"
        webName="server-address"
        webType="url"
        webAutoComplete="off"
        webIgnorePasswordManagers
        error={error}
        onSubmitEditing={handleContinue}
      />

      {parsedPreview?.security === 'http-private' ? (
        <View style={styles.securityMark}>
          <StatusPill label={t('Not encrypted (home network)')} tone="warning" />
        </View>
      ) : null}

      <TextField
        label={t('Server name (optional)')}
        placeholder={parsedPreview?.host ?? t('My Server')}
        value={nameInput}
        onChangeText={setNameInput}
        autoCapitalize="words"
        autoComplete="off"
        textContentType="none"
        nativeID="servix-server-name"
        webName="server-name"
        webAutoComplete="off"
        webIgnorePasswordManagers
      />

      {firstRunUrl ? (
        <View accessibilityRole="alert" style={styles.firstRunBox}>
          <Text style={styles.firstRunText}>
            {t('Open this address in a browser and create the first account there.')}
          </Text>
          <Button
            label={t('Open in browser')}
            variant="secondary"
            size="sm"
            onPress={() => void WebBrowser.openBrowserAsync(firstRunUrl)}
          />
        </View>
      ) : null}

      <Button
        label={pending ? t('Checking…') : t('Continue')}
        loading={pending}
        disabled={demoLoading}
        onPress={handleContinue}
      />

      <View style={styles.demoDivider}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>{t('or')}</Text>
        <View style={styles.dividerLine} />
      </View>

      <TechshanConnectCard
        compact
        onSynced={(sync: TechshanSyncResult) => {
          if (sync.imported.length === 1) {
            onServerReady(sync.imported[0]!.id);
          } else if (sync.imported.length > 1) {
            onSyncedMultiple?.();
          }
        }}
      />

      <Button
        label={t('Try Demo Server')}
        variant="secondary"
        loading={demoLoading}
        disabled={pending}
        icon={<Sparkles size={15} color={colors.brand2} />}
        onPress={() => void handleTryDemo()}
      />
      <Text style={styles.demoHint}>
        {t('Explore with local sample data — no server required.')}
      </Text>

      {pending ? (
        <Button label={t('Cancel')} variant="secondary" onPress={handleCancelProbe} />
      ) : onCancel ? (
        <Button label={t('Cancel')} variant="ghost" onPress={onCancel} />
      ) : null}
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
        <Text style={styles.heading}>{t('Connect to your server')}</Text>
        <Text style={styles.subheading}>
          {t('Enter the address you open your Servix panel at in a browser.')}
        </Text>

        {Platform.OS === 'web'
          ? React.createElement(
              'form',
              {
                autoComplete: 'off',
                noValidate: true,
                onSubmit: (e: { preventDefault: () => void }) => {
                  e.preventDefault();
                  handleContinue();
                },
              },
              serverFormFields,
            )
          : serverFormFields}

        <Pressable
          accessibilityRole="button"
          onPress={() => setShowHelp((s) => !s)}
          style={styles.helpToggle}
        >
          <Text style={styles.helpLink}>{t('How do I find it?')}</Text>
        </Pressable>

        {showHelp ? (
          <View style={styles.helpBox}>
            <Text style={styles.helpTitle}>{t('Finding your server address')}</Text>
            <Text style={styles.helpParagraph}>
              {t('Use the address you open the panel at in a browser. On the server, run `servix status` to see it.')}
            </Text>
            <Text style={styles.helpParagraph}>
              {t('• Home or office network: http://192.168.x.x:3210 works when your phone is on the same Wi-Fi.')}
            </Text>
            <Text style={styles.helpParagraph}>
              {t('• From anywhere with a VPN: turn on Tailscale or WireGuard in Server Settings › Network and connect your phone to the same VPN.')}
            </Text>
            <Text style={styles.helpParagraph}>
              {t('• Domain with HTTPS: run `sudo servix https <domain>` on the server and enter https://<domain>.')}
            </Text>
          </View>
        ) : null}
      </Card>

      <ConfirmSheet
        visible={Boolean(publicHttpConfirm)}
        title={t('Unencrypted connection')}
        message={t('Your password and everything you do here travel unencrypted. Use HTTPS (servix https).')}
        confirmLabel={t('Continue anyway')}
        cancelLabel={t('Cancel')}
        danger
        onCancel={() => setPublicHttpConfirm(null)}
        onConfirm={() => {
          const target = publicHttpConfirm;
          setPublicHttpConfirm(null);
          if (target) {
            void connectToAddress(target, true);
          }
        }}
      />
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
    marginBottom: spacing.sm,
  },
  card: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  heading: {
    color: colors.white,
    fontSize: 22,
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
  securityMark: {
    alignSelf: 'flex-start',
  },
  firstRunBox: {
    backgroundColor: colors.panel2,
    borderColor: colors.amber,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  firstRunText: {
    color: colors.amber,
    fontSize: 13,
    lineHeight: 19,
  },
  helpToggle: {
    alignSelf: 'center',
    paddingVertical: spacing.xs,
  },
  helpLink: {
    color: colors.link,
    fontSize: 14,
    fontWeight: '600',
  },
  helpBox: {
    backgroundColor: colors.panel2,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  helpTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  helpParagraph: {
    color: colors.ink2,
    fontSize: 13,
    lineHeight: 19,
  },
  demoDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.line,
  },
  dividerText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  demoHint: {
    color: colors.muted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: -6,
  },
});
