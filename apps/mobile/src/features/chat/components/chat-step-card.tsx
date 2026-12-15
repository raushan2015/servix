// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Hourglass,
  ShieldAlert,
  X,
} from 'lucide-react-native';
import type { ChatStep } from '@servix/types';
import { Button } from '@/components/button';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export interface ChatStepCardProps {
  step: ChatStep;
  deciding: boolean;
  onDecide?: (allow: boolean) => void;
}

export function ChatStepCard({ step, deciding, onDecide }: ChatStepCardProps) {
  const [open, setOpen] = useState(false);

  const failed = step.state === 'ran' && step.exitCode !== 0;
  const waiting = step.state === 'waiting';

  const riskLabel =
    step.risk === 'read'
      ? t('looks')
      : step.risk === 'change'
        ? t('changes')
        : t('cannot be undone');

  const riskColor =
    step.risk === 'read'
      ? colors.ink2
      : step.risk === 'change'
        ? colors.brand2
        : colors.amber;

  const stateNote =
    step.state === 'running'
      ? t('running…')
      : step.state === 'waiting'
        ? t('waits for your approval')
        : step.state === 'denied'
          ? t('refused — not run')
          : step.state === 'expired'
            ? t('not approved — not run')
            : failed
              ? t('failed (exit {code})', { code: step.exitCode ?? '?' })
              : step.approved
                ? t('ran on your approval')
                : t('ran');

  return (
    <View style={[styles.container, waiting && styles.containerWaiting]}>
      <Pressable
        disabled={!step.output}
        onPress={() => setOpen((o) => !o)}
        style={styles.header}
        accessibilityRole="button"
      >
        <View style={styles.iconWrap}>
          {step.state === 'running' ? (
            <ActivityIndicator size="small" color={colors.brand2} />
          ) : step.state === 'waiting' ? (
            <ShieldAlert size={15} color={colors.amber} />
          ) : step.state === 'denied' ? (
            <Ban size={15} color={colors.muted} />
          ) : step.state === 'expired' ? (
            <Hourglass size={15} color={colors.muted} />
          ) : failed ? (
            <CircleAlert size={15} color={colors.red} />
          ) : (
            <Check size={15} color={colors.green} />
          )}
        </View>
        <View style={styles.main}>
          <Text style={styles.command} selectable>
            {step.command}
          </Text>
          <Text style={styles.meta}>
            {step.reason ? `${step.reason} · ` : ''}
            <Text style={{ color: riskColor }}>{riskLabel}</Text>
            {' · '}
            {stateNote}
          </Text>
        </View>
        {step.output ? (
          open ? (
            <ChevronDown size={15} color={colors.muted} />
          ) : (
            <ChevronRight size={15} color={colors.muted} />
          )
        ) : null}
      </Pressable>

      {waiting && onDecide ? (
        <View style={styles.decisionBar}>
          <View style={styles.decisionButtons}>
            <Button
              label={t('Run it')}
              size="sm"
              variant="primary"
              loading={deciding}
              disabled={deciding}
              icon={<Check size={14} color={colors.white} />}
              onPress={() => onDecide(true)}
            />
            <Button
              label={t('Do not run')}
              size="sm"
              variant="secondary"
              disabled={deciding}
              icon={<X size={14} color={colors.ink} />}
              onPress={() => onDecide(false)}
            />
          </View>
          <Text style={styles.decisionHint}>{t('It runs exactly as shown, as root.')}</Text>
        </View>
      ) : null}

      {open && step.output ? (
        <View style={styles.outputBox}>
          <Text style={styles.outputText} selectable>
            {step.output}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.topbar,
    overflow: 'hidden',
  },
  containerWaiting: {
    borderColor: colors.amber,
    backgroundColor: colors.panel2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  iconWrap: {
    marginTop: 2,
  },
  main: {
    flex: 1,
    gap: 3,
  },
  command: {
    color: colors.ink,
    fontFamily: 'monospace',
    fontSize: 12,
    lineHeight: 17,
  },
  meta: {
    color: colors.muted,
    fontSize: 11,
  },
  decisionBar: {
    borderTopWidth: 1,
    borderTopColor: colors.lineStrong,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 6,
  },
  decisionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  decisionHint: {
    color: colors.muted,
    fontSize: 11,
  },
  outputBox: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.app,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  outputText: {
    color: colors.ink2,
    fontFamily: 'monospace',
    fontSize: 11,
    lineHeight: 16,
  },
});
