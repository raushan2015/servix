// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { t } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';
import { Button } from './button';
import { Sheet } from './sheet';

export interface ConfirmSheetProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  testID?: string;
}

export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
  testID,
}: ConfirmSheetProps) {
  return (
    <Sheet
      testID={testID}
      visible={visible}
      title={title}
      onClose={onCancel}
      footer={
        <View style={styles.actions}>
          <Button label={cancelLabel ?? t('Cancel')} variant="secondary" onPress={onCancel} disabled={loading} />
          <Button
            label={confirmLabel ?? t('Confirm')}
            variant={danger ? 'danger' : 'primary'}
            loading={loading}
            onPress={onConfirm}
          />
        </View>
      }
    >
      <Text style={styles.message}>{message}</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  message: {
    color: colors.ink2,
    fontSize: 14,
    lineHeight: 21,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.md,
  },
});
