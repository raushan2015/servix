// Author: RAUSHAN KUMAR CHAUDHARY
import React, { type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export interface SheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  fullScreen?: boolean;
  testID?: string;
}

export function Sheet({
  visible,
  title,
  subtitle,
  onClose,
  children,
  footer,
  fullScreen = false,
  testID,
}: SheetProps) {
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent={!fullScreen}
      animationType={Platform.OS === 'web' ? 'none' : 'slide'}
      presentationStyle={fullScreen ? 'fullScreen' : 'overFullScreen'}
      onRequestClose={onClose}
    >
      <View testID={testID} style={[styles.overlay, fullScreen && styles.overlayFull]}>
        {!fullScreen ? (
          <Pressable accessibilityLabel={t('Close')} style={styles.backdrop} onPress={onClose} />
        ) : null}
        <View style={[styles.sheet, fullScreen && styles.sheetFull]}>
          {!fullScreen ? <View style={styles.handle} /> : null}
          <View style={[styles.headerRow, fullScreen && styles.headerRowFull]}>
            <View style={styles.header}>
              <Text style={styles.title}>{title}</Text>
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Close')}
              onPress={onClose}
              style={styles.closeBtn}
            >
              <X size={16} color={colors.ink2} />
            </Pressable>
          </View>
          <ScrollView
            style={[styles.bodyScroll, fullScreen && styles.bodyScrollFull]}
            contentContainerStyle={[styles.body, fullScreen && styles.bodyFull]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={fullScreen}
          >
            {children}
          </ScrollView>
          {footer ? (
            <View style={[styles.footer, fullScreen && styles.footerFull]}>{footer}</View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  overlayFull: {
    justifyContent: 'flex-start',
    backgroundColor: colors.app,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.app,
    opacity: 0.72,
    zIndex: 1,
  },
  sheet: {
    position: 'relative',
    zIndex: 2,
    maxHeight: '85%',
    backgroundColor: colors.panel,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderTopWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
  sheetFull: {
    flex: 1,
    width: '100%',
    height: '100%',
    maxHeight: '100%',
    backgroundColor: colors.app,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderTopWidth: 0,
    paddingHorizontal: 0,
    paddingTop: Platform.OS === 'ios' ? 48 : spacing.md,
    paddingBottom: 0,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.lineStrong,
    marginBottom: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  headerRowFull: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    marginBottom: 0,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.topbar,
  },
  header: {
    flex: 1,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  title: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.ink2,
    fontSize: 12.5,
    marginTop: 4,
    lineHeight: 18,
  },
  bodyScroll: {
    flexShrink: 1,
  },
  bodyScrollFull: {
    flex: 1,
  },
  body: {
    gap: spacing.md,
    paddingBottom: spacing.xs,
  },
  bodyFull: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  footerFull: {
    marginTop: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: Platform.OS === 'ios' ? 28 : spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.topbar,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
