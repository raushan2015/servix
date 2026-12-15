// Author: RAUSHAN KUMAR CHAUDHARY
import type { HermesMessagingActionResult, HermesPlatformInfo, HermesWhatsAppOnboardingStatus } from '@servix/types';
import { FlaskConical, QrCode, RefreshCw } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { StatusPill } from '@/components/status-pill';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export interface HermesPlatformSheetEditorProps {
  platform: HermesPlatformInfo;
  gatewayRunning: boolean;
  saving: boolean;
  testing: boolean;
  startingWa: boolean;
  applyingWa: boolean;
  waStatus?: HermesWhatsAppOnboardingStatus;
  waPairingId: string | null;
  onSave: (enabled: boolean, env: Record<string, string>, clearEnv: string[], autoRestart: boolean) => Promise<void>;
  onTest: () => Promise<HermesMessagingActionResult>;
  onStartWa: (mode: 'bot' | 'self-chat', allowedUsers: string, resetSession: boolean) => void;
  onApplyWa: (mode: 'bot' | 'self-chat', allowedUsers: string) => void;
  onCancelWa: () => void;
}

/** Mobile configuration form for one Hermes messaging platform + connection test + WhatsApp QR linking. */
export function HermesPlatformSheetEditor({
  platform,
  gatewayRunning,
  saving,
  testing,
  startingWa,
  applyingWa,
  waStatus,
  waPairingId,
  onSave,
  onTest,
  onStartWa,
  onApplyWa,
  onCancelWa,
}: HermesPlatformSheetEditorProps) {
  const [enabled, setEnabled] = useState(platform.enabled);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(platform.envVars.filter((f) => f.isList && f.value !== null).map((f) => [f.key, f.value ?? ''])),
  );
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [testResult, setTestResult] = useState<HermesMessagingActionResult | null>(null);
  const [waMode, setWaMode] = useState<'bot' | 'self-chat'>(platform.whatsappSetup?.mode || 'bot');
  const [waAllowed, setWaAllowed] = useState(() => values.WHATSAPP_ALLOWED_USERS ?? '');

  const basicFields = platform.envVars.filter((f) => !f.advanced);
  const advancedFields = platform.envVars.filter((f) => f.advanced);

  const handleSave = async (restart: boolean) => {
    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(values)) {
      if (v.trim()) env[k] = v.trim();
    }
    const clearEnv = Object.entries(cleared)
      .filter(([, on]) => on)
      .map(([k]) => k);
    await onSave(enabled, env, clearEnv, restart);
    setCleared({});
  };

  const renderField = (field: HermesPlatformInfo['envVars'][number]) => {
    const isCleared = !!cleared[field.key];
    return (
      <View key={field.key} style={styles.fieldWrap}>
        <View style={styles.fieldHead}>
          <Text style={styles.fieldLabel}>
            {field.prompt}
            {field.required ? ' *' : ''}
          </Text>
          <View style={styles.fieldHeadRight}>
            {field.isSet && !isCleared ? (
              <StatusPill label={field.redactedValue ?? t('Configured')} tone="success" />
            ) : null}
            {field.isSet && !field.isList ? (
              <Pressable
                onPress={() => {
                  setCleared((prev) => ({ ...prev, [field.key]: !prev[field.key] }));
                  setValues((prev) => ({ ...prev, [field.key]: '' }));
                }}
              >
                <Text style={styles.clearLink}>{isCleared ? t('Keep existing') : t('Clear')}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        <TextField
          value={values[field.key] ?? ''}
          onChangeText={(txt) => {
            setCleared((prev) => ({ ...prev, [field.key]: false }));
            setValues((prev) => ({ ...prev, [field.key]: txt }));
          }}
          editable={!isCleared}
          secureTextEntry={field.isPassword}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={
            isCleared
              ? t('Will be removed on save')
              : field.isSet && !field.isList
                ? t('Leave blank to keep existing value')
                : field.isList
                  ? t('Comma-separated IDs (recommended)')
                  : field.key
          }
        />
        {field.description ? <Text style={styles.fieldHint}>{field.description}</Text> : null}
      </View>
    );
  };

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text style={styles.title}>{platform.name}</Text>
          {platform.description ? <Text style={styles.desc}>{platform.description}</Text> : null}
        </View>
        <Switch value={enabled} onValueChange={setEnabled} label={enabled ? t('Enabled') : t('Disabled')} />
      </View>

      {platform.errorMessage ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{platform.errorMessage}</Text>
        </View>
      ) : null}

      {testResult ? (
        <View
          style={[
            styles.bannerBox,
            !testResult.ok
              ? styles.errorBox
              : testResult.authPosture === 'deny_all' || testResult.authPosture === 'open'
                ? styles.warnBox
                : styles.okBox,
          ]}
        >
          <Text style={styles.bannerText}>{testResult.message}</Text>
        </View>
      ) : null}

      {platform.id === 'whatsapp' ? (
        <View style={styles.waBox}>
          <Text style={styles.waTitle}>{t('WhatsApp Web QR Pairing')}</Text>
          <Text style={styles.fieldHint}>{t('Link WhatsApp by scanning a QR code from Linked Devices.')}</Text>

          <View style={styles.modeRow}>
            {(['bot', 'self-chat'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setWaMode(m)}
                style={[styles.modeChip, waMode === m && styles.modeChipActive]}
              >
                <Text style={[styles.modeText, waMode === m && styles.modeTextActive]}>
                  {m === 'bot' ? t('Dedicated bot account') : t('Self-chat')}
                </Text>
              </Pressable>
            ))}
          </View>

          <TextField
            label={t('Allowed WhatsApp numbers (optional)')}
            value={waAllowed}
            onChangeText={setWaAllowed}
            placeholder="+15551234567"
            autoCapitalize="none"
          />

          {!waPairingId ? (
            <Button
              label={t('Link WhatsApp QR')}
              size="sm"
              loading={startingWa}
              icon={<QrCode size={13} color={colors.white} />}
              onPress={() => onStartWa(waMode, waAllowed, false)}
            />
          ) : (
            <View style={styles.qrBox}>
              <Text style={styles.qrStatus}>
                {waStatus?.status === 'installing'
                  ? t('Preparing WhatsApp bridge dependencies…')
                  : waStatus?.status === 'waiting'
                    ? t('Scan this QR code in WhatsApp → Linked Devices')
                    : waStatus?.status === 'connected'
                      ? t('Linked: {account}', { account: waStatus.accountName || waStatus.accountPhone || waStatus.accountId || t('Connected') })
                      : waStatus?.error || t('Starting WhatsApp Web session…')}
              </Text>
              {waStatus?.status === 'waiting' && waStatus.qrSvg ? (
                <View style={styles.svgFrame}>
                  <SvgXml xml={waStatus.qrSvg} width={190} height={190} />
                </View>
              ) : null}
              <View style={styles.rowActions}>
                {waStatus?.status === 'connected' ? (
                  <Button
                    label={t('Save & start gateway')}
                    size="sm"
                    loading={applyingWa}
                    onPress={() => onApplyWa(waMode, waAllowed)}
                  />
                ) : null}
                <Button label={t('Cancel pairing')} size="sm" variant="secondary" onPress={onCancelWa} />
              </View>
            </View>
          )}
        </View>
      ) : null}

      <View style={styles.fieldsList}>{basicFields.map(renderField)}</View>

      {advancedFields.length > 0 ? (
        <View style={styles.advSection}>
          <Pressable onPress={() => setShowAdvanced((v) => !v)}>
            <Text style={styles.advToggle}>
              {showAdvanced ? t('Hide advanced options') : t('Show {count} advanced options', { count: advancedFields.length })}
            </Text>
          </Pressable>
          {showAdvanced ? <View style={styles.fieldsList}>{advancedFields.map(renderField)}</View> : null}
        </View>
      ) : null}

      <View style={styles.footer}>
        <Button
          label={t('Test connection')}
          size="sm"
          variant="secondary"
          loading={testing}
          icon={<FlaskConical size={13} color={colors.ink} />}
          onPress={async () => {
            const res = await onTest();
            setTestResult(res);
          }}
        />
        {gatewayRunning ? (
          <Button
            label={t('Save & restart')}
            size="sm"
            variant="secondary"
            loading={saving}
            icon={<RefreshCw size={13} color="#67e8f9" />}
            onPress={() => void handleSave(true)}
          />
        ) : null}
        <Button
          label={t('Save settings')}
          size="sm"
          loading={saving}
          onPress={() => void handleSave(false)}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, gap: spacing.md },
  headerRow: { gap: spacing.sm },
  titleWrap: { gap: 3 },
  title: { color: colors.white, fontSize: 15, fontWeight: '700' },
  desc: { color: colors.ink2, fontSize: 12, lineHeight: 17 },
  fieldsList: { gap: spacing.sm + 2 },
  fieldWrap: { gap: 4 },
  fieldHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  fieldHeadRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fieldLabel: { color: colors.ink, fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  fieldHint: { color: colors.muted, fontSize: 11.5, lineHeight: 16 },
  clearLink: { color: '#fcd34d', fontSize: 11.5, fontWeight: '600' },
  advSection: { gap: spacing.sm },
  advToggle: { color: '#67e8f9', fontSize: 12.5, fontWeight: '600' },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.xs },
  bannerBox: { borderRadius: radii.md, borderWidth: 1, padding: spacing.sm },
  okBox: { backgroundColor: 'rgba(16,185,129,0.12)', borderColor: 'rgba(52,211,153,0.4)' },
  warnBox: { backgroundColor: 'rgba(245,158,11,0.12)', borderColor: 'rgba(251,191,36,0.4)' },
  errorBox: { borderRadius: radii.md, borderWidth: 1, padding: spacing.sm, backgroundColor: 'rgba(239,68,68,0.12)', borderColor: 'rgba(248,113,113,0.4)' },
  errorText: { color: '#fecaca', fontSize: 12 },
  bannerText: { color: colors.ink, fontSize: 12, lineHeight: 17 },
  waBox: { borderRadius: radii.md, borderWidth: 1, borderColor: 'rgba(52,211,153,0.35)', backgroundColor: 'rgba(16,185,129,0.06)', padding: spacing.sm + 2, gap: spacing.sm },
  waTitle: { color: colors.white, fontSize: 13.5, fontWeight: '700' },
  modeRow: { flexDirection: 'row', gap: spacing.xs },
  modeChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.panel2 },
  modeChipActive: { borderColor: colors.brand, backgroundColor: 'rgba(59,130,246,0.16)' },
  modeText: { color: colors.ink2, fontSize: 12, fontWeight: '600' },
  modeTextActive: { color: colors.white },
  qrBox: { alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: radii.md, backgroundColor: '#07111e', borderWidth: 1, borderColor: colors.line },
  qrStatus: { color: '#a5f3fc', fontSize: 12.5, fontWeight: '600', textAlign: 'center' },
  svgFrame: { backgroundColor: '#ffffff', padding: 8, borderRadius: radii.sm },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
