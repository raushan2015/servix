// Author: RAUSHAN KUMAR CHAUDHARY
import type { AiAgentTool, HermesConfigOverview } from '@servix/types';
import { ArrowUpCircle, Download, MessageSquare, RotateCcw, Settings2, ShieldCheck } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { StatusPill, type StatusTone } from '@/components/status-pill';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { agentTheme } from '../agent-themes';
import { GradientBar } from './gradient-bar';

export interface HermesRuntimeCardProps {
  tool: AiAgentTool;
  config?: HermesConfigOverview;
  busy: boolean;
  resetting: boolean;
  onInstall: () => void;
  onUpdate: () => void;
  onConfigure: () => void;
  onMessaging: () => void;
  onResetSessions: () => void;
}

/** Featured mobile card for the Servix-managed Hermes Agent runtime. */
export function HermesRuntimeCard({
  tool,
  config,
  busy,
  resetting,
  onInstall,
  onUpdate,
  onConfigure,
  onMessaging,
  onResetSessions,
}: HermesRuntimeCardProps) {
  const theme = agentTheme('hermes');
  const current = !tool.broken && !!tool.version && !!tool.latest && !tool.updateAvailable;
  const status: { label: string; tone: StatusTone } = !tool.installed
    ? { label: t('Not installed'), tone: 'neutral' }
    : tool.broken
      ? { label: t('Needs repair'), tone: 'danger' }
      : tool.signedIn
        ? { label: t('Ready'), tone: 'success' }
        : { label: t('Provider needed'), tone: 'warning' };

  return (
    <Card style={[styles.card, { borderColor: theme.borderColor }]}>
      <GradientBar stops={theme.stops} height={3.5} />
      <View style={styles.body}>
        <View style={styles.header}>
          <View style={[styles.badge, { backgroundColor: theme.pillBg, borderColor: theme.pillBorder }]}>
            <Text style={[styles.markText, { color: theme.accentLight }]}>{theme.mark}</Text>
          </View>
          <View style={styles.titleCol}>
            <Text style={styles.title}>{t('Managed Open Runtime — Hermes Agent')}</Text>
            <View style={styles.isolationRow}>
              <ShieldCheck size={12} color="#6ee7b7" />
              <Text style={styles.isolationText}>
                {config?.runAsUser ? t('Isolated user: {user}', { user: config.runAsUser }) : t('Isolated runtime')}
              </Text>
            </View>
          </View>
          <StatusPill label={status.label} tone={status.tone} />
        </View>

        <Text style={styles.subtitle}>
          {t('Open-source MIT agent from Nous Research for bring-your-own API keys and local Ollama / vLLM models, synced with stable GitHub releases.')}
        </Text>

        <View style={styles.metaList}>
          <View style={styles.metaRow}>
            <Text style={styles.metaKey}>{t('Installed')}</Text>
            <Text style={[styles.metaVal, { color: tool.installed ? '#bae6fd' : colors.muted }]} numberOfLines={1}>
              {tool.installed ? `${tool.version ?? t('yes')}${config?.commit ? ` · ${config.commit.slice(0, 7)}` : ''}` : '—'}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaKey}>{t('GitHub stable')}</Text>
            <Text style={[styles.metaVal, { color: tool.updateAvailable ? '#fcd34d' : current ? '#6ee7b7' : colors.ink2 }]} numberOfLines={1}>
              {current ? t('{latest} — up to date', { latest: tool.latest ?? '' }) : (tool.latest ?? t('checking…'))}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaKey}>{t('Active model')}</Text>
            <Text style={styles.metaVal} numberOfLines={1}>
              {config?.activeProvider
                ? `${config.activeProvider}${config.defaultModel ? ` · ${config.defaultModel}` : ''}`
                : (tool.account ?? '—')}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaKey}>{t('Backups & sessions')}</Text>
            <Text style={[styles.metaVal, { color: colors.ink2 }]} numberOfLines={1}>
              {config ? t('{backups} backups · {sessions} sessions', { backups: config.backupsCount, sessions: config.activeSessionsCount }) : '—'}
            </Text>
          </View>
          {tool.installed && !tool.broken ? (
            <View style={styles.metaRow}>
              <Text style={styles.metaKey}>{t('Messaging gateway')}</Text>
              <Text style={[styles.metaVal, { color: config?.gatewayRunning ? '#67e8f9' : colors.ink2 }]} numberOfLines={1}>
                {config?.gatewayRunning
                  ? (config.connectedPlatformsCount ?? 0) > 0
                    ? t('Gateway running · {count} connected', { count: config.connectedPlatformsCount ?? 0 })
                    : t('Gateway running')
                  : t('Gateway stopped')}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.actions}>
          {!tool.installed ? (
            <Button
              label={t('Enable Hermes')}
              size="sm"
              loading={busy}
              icon={<Download size={13} color={colors.white} />}
              onPress={onInstall}
            />
          ) : (
            <>
              {!tool.broken ? (
                <>
                  <Button
                    label={t('Configure Providers')}
                    size="sm"
                    icon={<Settings2 size={13} color={colors.white} />}
                    onPress={onConfigure}
                  />
                  <Button
                    label={t('Messaging')}
                    size="sm"
                    variant="secondary"
                    icon={<MessageSquare size={13} color="#67e8f9" />}
                    onPress={onMessaging}
                  />
                </>
              ) : null}
              <Button
                label={current ? t('Reinstall') : t('Update')}
                size="sm"
                variant="secondary"
                loading={busy}
                icon={current ? <RotateCcw size={13} color={colors.ink} /> : <ArrowUpCircle size={13} color="#fcd34d" />}
                onPress={onUpdate}
              />
              {(config?.activeSessionsCount ?? 0) > 0 ? (
                <Button
                  label={t('Reset my sessions')}
                  size="sm"
                  variant="secondary"
                  loading={resetting}
                  onPress={onResetSessions}
                />
              ) : null}
            </>
          )}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
  },
  body: {
    padding: spacing.md,
    gap: spacing.sm + 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  markText: {
    fontSize: 14,
    fontWeight: '700',
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    color: colors.white,
    fontSize: 14.5,
    fontWeight: '700',
  },
  isolationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  isolationText: {
    color: '#a7f3d0',
    fontSize: 11.5,
    fontWeight: '600',
  },
  subtitle: {
    color: colors.ink2,
    fontSize: 12,
    lineHeight: 17,
  },
  metaList: {
    gap: 4,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  metaKey: {
    color: colors.muted,
    fontSize: 12,
  },
  metaVal: {
    flexShrink: 1,
    color: colors.white,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'right',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
});
