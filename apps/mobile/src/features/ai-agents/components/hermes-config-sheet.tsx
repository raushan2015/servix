// Author: RAUSHAN KUMAR CHAUDHARY
import type { HermesConfigOverview, HermesProviderId } from '@servix/types';
import type { ConfigureHermesProviderInput, ResetHermesSessionsInput, SetHermesModelInput } from '@servix/validation';
import { Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { HERMES_PROVIDER_OPTIONS } from '../hermes-providers';

export interface HermesConfigSheetProps {
  visible: boolean;
  config: HermesConfigOverview | null;
  savingProvider: boolean;
  savingModel: boolean;
  removingProvider: boolean;
  resettingSessions: boolean;
  error: string | null;
  onClose: () => void;
  onSaveProvider: (input: ConfigureHermesProviderInput) => Promise<void>;
  onSaveModel: (input: SetHermesModelInput) => Promise<void>;
  onRemoveProvider: (provider: string) => void;
  onResetSessions: (input: ResetHermesSessionsInput) => void;
}

/** Native mobile sheet for configuring Hermes providers, API keys, local Ollama/vLLM endpoints, default model, and sessions. */
export function HermesConfigSheet({
  visible,
  config,
  savingProvider,
  savingModel,
  removingProvider,
  resettingSessions,
  error,
  onClose,
  onSaveProvider,
  onSaveModel,
  onRemoveProvider,
  onResetSessions,
}: HermesConfigSheetProps) {
  const initialOpt =
    HERMES_PROVIDER_OPTIONS.find((o) => o.id === (config?.activeProvider as HermesProviderId)) ?? HERMES_PROVIDER_OPTIONS[0]!;
  const [provider, setProvider] = useState<HermesProviderId>(initialOpt.id);
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(config?.baseUrl ?? initialOpt.defaultBaseUrl ?? '');
  const [defaultModel, setDefaultModel] = useState(config?.defaultModel ?? initialOpt.defaultModel);
  const [label, setLabel] = useState('');

  const [modelProvider, setModelProvider] = useState<HermesProviderId>(initialOpt.id);
  const [modelName, setModelName] = useState(config?.defaultModel ?? initialOpt.defaultModel);

  const selectedOpt = HERMES_PROVIDER_OPTIONS.find((o) => o.id === provider) ?? HERMES_PROVIDER_OPTIONS[0]!;

  const pickProvider = (next: HermesProviderId) => {
    setProvider(next);
    const opt = HERMES_PROVIDER_OPTIONS.find((o) => o.id === next);
    if (opt) {
      setBaseUrl(opt.defaultBaseUrl ?? '');
      setDefaultModel(opt.defaultModel);
    }
  };

  const handleSaveProvider = async () => {
    await onSaveProvider({
      provider,
      ...(apiKey.trim() && { apiKey: apiKey.trim() }),
      ...(baseUrl.trim() && { baseUrl: baseUrl.trim() }),
      ...(defaultModel.trim() && { defaultModel: defaultModel.trim() }),
      ...(label.trim() && { label: label.trim() }),
      makeDefault: true,
    });
    setApiKey('');
    setLabel('');
    setModelProvider(provider);
    if (defaultModel.trim()) setModelName(defaultModel.trim());
  };

  const handleSaveModel = async () => {
    if (!modelName.trim()) return;
    await onSaveModel({ provider: modelProvider, defaultModel: modelName.trim() });
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('Configure Hermes Agent')}
      subtitle={t('Add an API key or local LLM endpoint (Ollama, vLLM, LM Studio) and choose the default model for AI Chat.')}
    >
      <View style={styles.stack}>
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {config && config.configuredProviders.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('Configured providers')}</Text>
            <Card padded={false}>
              {config.configuredProviders.map((p, idx) => (
                <ListRow
                  key={p.provider}
                  title={p.name}
                  subtitle={p.labels.length ? p.labels.join(', ') : t('{count} credential', { count: p.credentialCount })}
                  borderBottom={idx < config.configuredProviders.length - 1}
                  trailing={
                    <View style={styles.rowRight}>
                      {p.active ? <StatusPill label={t('Active')} tone="success" /> : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('Remove {name}', { name: p.name })}
                        disabled={removingProvider}
                        onPress={() => onRemoveProvider(p.provider)}
                        style={styles.iconBtn}
                      >
                        <Trash2 size={14} color="#fda4af" />
                      </Pressable>
                    </View>
                  }
                />
              ))}
            </Card>
          </View>
        ) : null}

        <Card style={styles.formCard}>
          <Text style={styles.sectionTitle}>{t('Active provider & default model')}</Text>
          <View style={styles.chipsWrap}>
            {HERMES_PROVIDER_OPTIONS.map((opt) => {
              const active = modelProvider === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    setModelProvider(opt.id);
                    setModelName(opt.defaultModel);
                  }}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextField
            label={t('Default model')}
            value={modelName}
            onChangeText={setModelName}
            placeholder="anthropic/claude-sonnet-4.6"
            autoCapitalize="none"
          />
          <Button
            label={savingModel ? t('Saving…') : t('Apply default model')}
            size="sm"
            variant="secondary"
            loading={savingModel}
            disabled={!modelName.trim()}
            onPress={() => void handleSaveModel()}
          />
        </Card>

        <Card style={styles.formCard}>
          <Text style={styles.sectionTitle}>{t('Add or update provider credential')}</Text>
          <View style={styles.chipsWrap}>
            {HERMES_PROVIDER_OPTIONS.map((opt) => {
              const active = provider === opt.id;
              return (
                <Pressable key={opt.id} onPress={() => pickProvider(opt.id)} style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {selectedOpt.needsBaseUrl || provider === 'lmstudio' ? (
            <View style={styles.urlBlock}>
              {provider === 'custom' ? (
                <View style={styles.chipsWrap}>
                  <Pressable onPress={() => setBaseUrl('http://127.0.0.1:11434/v1')} style={styles.chip}>
                    <Text style={styles.chipText}>{t('Ollama preset (:11434)')}</Text>
                  </Pressable>
                  <Pressable onPress={() => setBaseUrl('http://127.0.0.1:8000/v1')} style={styles.chip}>
                    <Text style={styles.chipText}>{t('vLLM preset (:8000)')}</Text>
                  </Pressable>
                </View>
              ) : null}
              <TextField
                label={t('Endpoint Base URL')}
                value={baseUrl}
                onChangeText={setBaseUrl}
                placeholder="http://127.0.0.1:11434/v1"
                autoCapitalize="none"
                keyboardType="url"
              />
            </View>
          ) : null}

          <TextField
            label={selectedOpt.needsKey ? t('API key') : t('API key (optional for local servers)')}
            value={apiKey}
            onChangeText={setApiKey}
            placeholder={selectedOpt.needsKey ? 'sk-...' : t('Optional')}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextField
            label={t('Default model')}
            value={defaultModel}
            onChangeText={setDefaultModel}
            placeholder={selectedOpt.defaultModel}
            autoCapitalize="none"
          />
          <TextField
            label={t('Label (optional)')}
            value={label}
            onChangeText={setLabel}
            placeholder={t('Primary key')}
          />
          <Button
            label={savingProvider ? t('Saving…') : t('Save provider & activate')}
            loading={savingProvider}
            disabled={(selectedOpt.needsKey && !apiKey.trim()) || (selectedOpt.needsBaseUrl && !baseUrl.trim())}
            onPress={() => void handleSaveProvider()}
          />
        </Card>

        {config ? (
          <Card style={styles.formCard}>
            <Text style={styles.sectionTitle}>{t('Per-user AI Chat sessions ({count} active)', { count: config.activeSessionsCount })}</Text>
            <Text style={styles.muted}>
              {t('Each administrator has an isolated Hermes profile with shared memory disabled.')}
            </Text>
            <View style={styles.rowRight}>
              <Button
                label={t('Reset mine')}
                size="sm"
                variant="secondary"
                loading={resettingSessions}
                onPress={() => onResetSessions({ scope: 'mine' })}
              />
              <Button
                label={t('Reset all')}
                size="sm"
                variant="danger"
                loading={resettingSessions}
                onPress={() => onResetSessions({ scope: 'all' })}
              />
            </View>
          </Card>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.md,
  },
  section: {
    gap: spacing.xs + 2,
  },
  sectionTitle: {
    color: colors.white,
    fontSize: 13.5,
    fontWeight: '700',
  },
  formCard: {
    padding: spacing.md,
    gap: spacing.sm + 2,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.panel2,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipActive: {
    borderColor: 'rgba(245, 158, 11, 0.7)',
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
  },
  chipText: {
    color: colors.ink2,
    fontSize: 11.5,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#fcd34d',
  },
  urlBlock: {
    gap: spacing.xs + 2,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconBtn: {
    padding: 6,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
  },
  errorBox: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: 'rgba(240, 67, 90, 0.45)',
    backgroundColor: 'rgba(240, 67, 90, 0.12)',
    padding: spacing.sm + 2,
  },
  errorText: {
    color: '#fda4af',
    fontSize: 12.5,
  },
  muted: {
    color: colors.muted,
    fontSize: 12,
  },
});
