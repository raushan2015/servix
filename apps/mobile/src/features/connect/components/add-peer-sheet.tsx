// Author: RAUSHAN KUMAR CHAUDHARY
import { CONNECT_PHASE1_SCOPES, type ConnectProbeResult, type ConnectScope } from '@servix/types';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { ApiError } from '@/lib/api';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { useCreateConnectionRequest, useProbePeer } from '../api/actions';

export interface AddPeerSheetProps {
  visible: boolean;
  serverId: string;
  initialAddress?: string;
  initialPort?: number;
  onClose: () => void;
}

export function AddPeerSheet({
  visible,
  serverId,
  initialAddress = '',
  initialPort,
  onClose,
}: AddPeerSheetProps) {
  const [address, setAddress] = useState(initialAddress);
  const [port, setPort] = useState(String(initialPort ?? 3210));
  const [probe, setProbe] = useState<ConnectProbeResult | null>(null);
  const [authMode, setAuthMode] = useState<'password' | 'pairing'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);
  const [pairingCode, setPairingCode] = useState('');
  const [fingerprintTrusted, setFingerprintTrusted] = useState(false);
  const [scopes, setScopes] = useState<ConnectScope[]>([...CONNECT_PHASE1_SCOPES]);
  const [sent, setSent] = useState(false);

  const probeMut = useProbePeer(serverId);
  const requestMut = useCreateConnectionRequest(serverId);

  useEffect(() => {
    if (!visible) return;
    setAddress(initialAddress);
    setPort(String(initialPort ?? 3210));
    setProbe(null);
    setFingerprintTrusted(false);
    setSent(false);
    setNeedsTwoFactor(false);
    setPassword('');
    setTwoFactorCode('');
    setPairingCode('');
  }, [visible, initialAddress, initialPort]);

  const handleProbe = async () => {
    setProbe(null);
    setFingerprintTrusted(false);
    setNeedsTwoFactor(false);
    const parsedPort = port.trim() ? Number(port) : undefined;
    const res = await probeMut.mutateAsync({ address: address.trim(), port: parsedPort });
    setProbe(res);
  };

  const handleConnect = async () => {
    if (!probe) return;
    try {
      await requestMut.mutateAsync({
        address: probe.address,
        expectedFingerprint: probe.peer.fingerprint,
        requestedScopes: scopes.length ? scopes : ['monitoring:read'],
        ...(authMode === 'pairing'
          ? { pairingCode: pairingCode.trim() }
          : {
              email: email.trim(),
              password,
              ...(twoFactorCode.trim() ? { twoFactorCode: twoFactorCode.trim() } : {}),
            }),
      });
      setPassword('');
      setTwoFactorCode('');
      setSent(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TWO_FACTOR_REQUIRED') {
        setNeedsTwoFactor(true);
      }
    }
  };

  const toggleScope = (scope: ConnectScope) => {
    setScopes((prev) => (prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]));
  };

  const errMsg =
    (probeMut.error instanceof Error ? probeMut.error.message : null) ??
    (requestMut.error instanceof Error ? requestMut.error.message : null);

  return (
    <Sheet
      visible={visible}
      title={t('Add Server')}
      subtitle={t('Connect another independent Servix server')}
      onClose={onClose}
      footer={
        sent ? (
          <Button label={t('Done')} onPress={onClose} />
        ) : (
          <View style={styles.footerRow}>
            <Button label={t('Cancel')} variant="secondary" onPress={onClose} />
            {!probe ? (
              <Button
                label={probeMut.isPending ? t('Verifying…') : t('Verify Server')}
                loading={probeMut.isPending}
                disabled={!address.trim()}
                onPress={() => void handleProbe()}
              />
            ) : (
              <Button
                label={requestMut.isPending ? t('Sending…') : t('Connect')}
                loading={requestMut.isPending}
                disabled={
                  !probe.peer.compatible ||
                  probe.existingTrustStatus === 'trusted' ||
                  !fingerprintTrusted ||
                  (authMode === 'password' ? !email.trim() || !password : !pairingCode.trim())
                }
                onPress={() => void handleConnect()}
              />
            )}
          </View>
        )
      }
    >
      {sent ? (
        <Card style={styles.successBox}>
          <Text style={styles.successTitle}>{t('Pending Approval')}</Text>
          <Text style={styles.muted}>
            {t(
              'Connection request sent to {name}. An administrator on {name} must accept the request before monitoring starts.',
              { name: probe?.peer.displayName ?? address },
            )}
          </Text>
        </Card>
      ) : (
        <View style={styles.stack}>
          {errMsg ? <Text style={styles.errorText}>{errMsg}</Text> : null}

          <TextField
            label={t('Server IP, hostname, or URL')}
            value={address}
            onChangeText={(v) => {
              setAddress(v);
              setFingerprintTrusted(false);
              if (probe) setProbe(null);
            }}
            placeholder="192.168.1.101"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <TextField
            label={t('Port')}
            value={port}
            onChangeText={(v) => {
              setPort(v);
              setFingerprintTrusted(false);
              if (probe) setProbe(null);
            }}
            keyboardType="numeric"
            placeholder="3210"
          />

          {probe ? (
            <View style={styles.stack}>
              <Card style={styles.probeCard}>
                <View style={styles.probeHeader}>
                  <Text style={styles.probeName}>{probe.peer.displayName}</Text>
                  <StatusPill
                    label={
                      probe.peer.transportSecurity === 'https'
                        ? t('HTTPS Verified')
                        : t('E2EE Encrypted')
                    }
                    tone="success"
                  />
                </View>
                <Text style={styles.muted}>
                  {probe.address} · Servix {probe.peer.appVersion}
                </Text>
                <Text style={styles.fpLabel}>{t('Identity Fingerprint')}</Text>
                <Text style={styles.fpValue}>{probe.peer.fingerprint}</Text>
                {probe.peer.transportSecurity !== 'https' ? (
                  <Text style={styles.fpWarn}>
                    {t('Verify this fingerprint on the target server under Settings › Servix Connect before sending credentials over HTTP.')}
                  </Text>
                ) : null}
                <Switch
                  label={t('I verified and trust this server fingerprint')}
                  value={fingerprintTrusted}
                  onValueChange={setFingerprintTrusted}
                />
              </Card>

              <View style={styles.modeRow}>
                <Pressable
                  onPress={() => setAuthMode('password')}
                  style={[styles.modePill, authMode === 'password' && styles.modePillActive]}
                >
                  <Text style={[styles.modeText, authMode === 'password' && styles.modeTextActive]}>
                    {t('Admin Login')}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setAuthMode('pairing')}
                  style={[styles.modePill, authMode === 'pairing' && styles.modePillActive]}
                >
                  <Text style={[styles.modeText, authMode === 'pairing' && styles.modeTextActive]}>
                    {t('Pairing Code')}
                  </Text>
                </Pressable>
              </View>

              {authMode === 'password' ? (
                <>
                  <TextField
                    label={t('Remote Admin Email')}
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholder="admin@example.com"
                  />
                  <TextField
                    label={t('Password')}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    placeholder="••••••••"
                  />
                  {needsTwoFactor ? (
                    <TextField
                      label={t('Two-Factor Code')}
                      value={twoFactorCode}
                      onChangeText={setTwoFactorCode}
                      placeholder="123456"
                    />
                  ) : null}
                </>
              ) : (
                <TextField
                  label={t('One-Time Pairing Code')}
                  value={pairingCode}
                  onChangeText={setPairingCode}
                  autoCapitalize="characters"
                  placeholder="SVX-XXXX-XXXX-XXXX"
                />
              )}

              <Text style={styles.sectionLabel}>{t('Requested Read-Only Scopes')}</Text>
              {CONNECT_PHASE1_SCOPES.map((scope) => (
                <Switch
                  key={scope}
                  label={scope}
                  value={scopes.includes(scope)}
                  onValueChange={() => toggleScope(scope)}
                />
              ))}
            </View>
          ) : null}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  footerRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
  errorText: { color: colors.red, fontSize: 12.5 },
  probeCard: { gap: spacing.xs },
  probeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  probeName: { color: colors.white, fontSize: 15, fontWeight: '700', flex: 1 },
  muted: { color: colors.ink2, fontSize: 12 },
  fpLabel: { color: colors.muted, fontSize: 11, marginTop: 4 },
  fpValue: { color: colors.brand2, fontSize: 11.5, fontFamily: 'monospace' },
  fpWarn: { color: colors.amber, fontSize: 11.5, lineHeight: 16, marginTop: 4 },
  modeRow: { flexDirection: 'row', gap: spacing.sm },
  modePill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
  },
  modePillActive: {
    borderColor: colors.brand,
    backgroundColor: colors.navPill,
  },
  modeText: { color: colors.ink2, fontSize: 12.5, fontWeight: '600' },
  modeTextActive: { color: colors.white },
  sectionLabel: { color: colors.ink2, fontSize: 12.5, fontWeight: '600' },
  successBox: { gap: spacing.xs, borderColor: colors.green2 },
  successTitle: { color: colors.green, fontSize: 15, fontWeight: '700' },
});
