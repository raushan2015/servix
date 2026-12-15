// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Bot, Download, File as FileIcon, FileText, Image as ImageIcon, User } from 'lucide-react-native';
import { useMarkdown } from 'react-native-marked';
import type { ChatAttachment, ChatMessageItem } from '@servix/types';
import { bytes } from '@/lib/format';
import { t } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';
import { activityLabel, ChatActivityList } from './chat-activity-list';
import { ChatStepCard } from './chat-step-card';

const PREVIEWABLE_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
]);

export interface ChatMessageCardProps {
  message: ChatMessageItem;
  chatId?: string;
  serverAddress?: string;
  authToken?: string | null;
  isRemotePeer?: boolean;
  deciding: boolean;
  onDecide: (messageId: string, stepId: string, allow: boolean) => void;
  onDownloadAttachment?: (attachment: ChatAttachment) => void;
}

export function ChatMessageCard({
  message,
  chatId,
  serverAddress,
  authToken,
  isRemotePeer = false,
  deciding,
  onDecide,
  onDownloadAttachment,
}: ChatMessageCardProps) {
  const isAssistant = message.role === 'assistant';
  const attachments = message.attachments ?? [];
  const activities = message.activities ?? [];
  const activeActivity = [...activities].reverse().find((a) => a.state === 'running');
  const pendingStatus = activeActivity
    ? activityLabel(activeActivity)
    : message.steps.some((s) => s.state === 'running')
      ? t('Running a command on the server…')
      : t('Working…');
  const markdownElements = useMarkdown(message.content || '', {
    colorScheme: 'dark',
    theme: {
      colors: {
        background: colors.panel,
        text: colors.ink,
        link: colors.link,
        border: colors.line,
        code: colors.topbar,
      },
    },
  });

  const base = serverAddress ? serverAddress.replace(/\/+$/, '') : '';

  return (
    <View style={[styles.row, isAssistant ? styles.assistantRow : styles.userRow]}>
      <View style={styles.header}>
        <View style={[styles.avatar, isAssistant ? styles.assistantAvatar : styles.userAvatar]}>
          {isAssistant ? (
            <Bot size={14} color={colors.brand2} />
          ) : (
            <User size={14} color={colors.ink} />
          )}
        </View>
        <Text style={styles.author}>
          {isAssistant ? message.model || t('Assistant') : message.authorName || t('You')}
        </Text>
        {message.status === 'pending' ? (
          <View style={styles.pendingWrap}>
            <ActivityIndicator size="small" color={colors.brand2} style={styles.pendingSpinner} />
            <Text style={styles.pendingTag} numberOfLines={1}>
              {pendingStatus}
            </Text>
          </View>
        ) : message.status === 'failed' ? (
          <Text style={styles.failedTag}>{t('Failed')}</Text>
        ) : null}
      </View>

      <ChatActivityList activities={activities} pending={message.status === 'pending'} />

      {message.steps.length > 0 ? (
        <View style={styles.stepsList}>
          {message.steps.map((step) => (
            <ChatStepCard
              key={step.id}
              step={step}
              deciding={deciding}
              onDecide={(allow) => onDecide(message.id, step.id, allow)}
            />
          ))}
        </View>
      ) : null}

      {message.content ? (
        <View style={styles.contentWrap}>
          {isAssistant && markdownElements.length > 0 ? (
            markdownElements.map((element, index) => (
              <React.Fragment key={`md-${message.id}-${index}`}>{element}</React.Fragment>
            ))
          ) : (
            <Text style={styles.messageText} selectable>
              {message.content}
            </Text>
          )}
        </View>
      ) : message.status === 'pending' && message.steps.length === 0 && activities.length === 0 ? (
        <Text style={styles.thinkingText}>{t('Thinking…')}</Text>
      ) : null}

      {attachments.length > 0 ? (
        <View style={styles.attachmentsWrap}>
          {isAssistant ? (
            <Text style={styles.attachmentsHeading}>
              {t('Modified & generated files')} ({attachments.length})
            </Text>
          ) : null}
          {attachments.map((att) => {
            const isImage = PREVIEWABLE_IMAGE_MIMES.has(att.mimeType.toLowerCase());
            const inlineUri =
              !isRemotePeer && isImage && chatId && base
                ? `${base}/api/v1/chats/${chatId}/attachments/${att.id}?inline=1`
                : null;
            return (
              <View key={att.id} style={styles.attCard}>
                {inlineUri ? (
                  <Image
                    source={{
                      uri: inlineUri,
                      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
                    }}
                    style={styles.attImage}
                    contentFit="contain"
                  />
                ) : null}
                <View style={styles.attRow}>
                  <View style={styles.attIconBox}>
                    {isImage ? (
                      <ImageIcon size={15} color={colors.brand2} />
                    ) : att.mimeType.startsWith('text/') || att.mimeType === 'application/pdf' ? (
                      <FileText size={15} color={colors.brand2} />
                    ) : (
                      <FileIcon size={15} color={colors.brand2} />
                    )}
                  </View>
                  <View style={styles.attInfo}>
                    <View style={styles.attTitleRow}>
                      <Text style={styles.attName} numberOfLines={1}>
                        {att.name}
                      </Text>
                      {att.origin === 'modified' ? (
                        <View style={[styles.originBadge, styles.modifiedBadge]}>
                          <Text style={[styles.originBadgeText, styles.modifiedText]}>
                            {t('Modified')}
                          </Text>
                        </View>
                      ) : att.origin === 'created' ? (
                        <View style={[styles.originBadge, styles.createdBadge]}>
                          <Text style={[styles.originBadgeText, styles.createdText]}>
                            {t('Generated')}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.attSize}>{bytes(att.size)}</Text>
                  </View>
                  {onDownloadAttachment && !isRemotePeer ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('Download {name}', { name: att.name })}
                      onPress={() => onDownloadAttachment(att)}
                      style={styles.downloadBtn}
                    >
                      <Download size={13} color={colors.white} />
                      <Text style={styles.downloadBtnText}>{t('Download')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    borderRadius: radii.card,
    padding: spacing.lg,
    borderWidth: 1,
    gap: spacing.sm,
  },
  assistantRow: {
    backgroundColor: colors.panel,
    borderColor: colors.line,
  },
  userRow: {
    backgroundColor: colors.panel2,
    borderColor: colors.lineStrong,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  avatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assistantAvatar: {
    backgroundColor: colors.navPill,
  },
  userAvatar: {
    backgroundColor: colors.panel3,
  },
  author: {
    flexShrink: 1,
    color: colors.ink,
    fontWeight: '600',
    fontSize: 13,
  },
  pendingWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    minWidth: 0,
  },
  pendingSpinner: {
    transform: [{ scale: 0.7 }],
  },
  pendingTag: {
    flexShrink: 1,
    color: colors.brand2,
    fontWeight: '500',
    fontSize: 11,
  },
  failedTag: {
    marginLeft: 'auto',
    color: colors.red,
    fontWeight: '500',
    fontSize: 11,
  },
  stepsList: {
    gap: spacing.sm,
  },
  contentWrap: {
    gap: 4,
  },
  messageText: {
    color: colors.ink,
    fontSize: 14,
    lineHeight: 20,
  },
  thinkingText: {
    color: colors.muted,
    fontSize: 13,
    fontStyle: 'italic',
  },
  attachmentsWrap: {
    marginTop: 4,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 8,
  },
  attachmentsHeading: {
    color: colors.ink2,
    fontSize: 11,
    fontWeight: '600',
  },
  attCard: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.app,
    overflow: 'hidden',
  },
  attImage: {
    width: '100%',
    height: 170,
    backgroundColor: '#020a14',
  },
  attRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
  },
  attIconBox: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  attTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  attName: {
    flexShrink: 1,
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  attSize: {
    color: colors.muted,
    fontSize: 10.5,
  },
  originBadge: {
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  modifiedBadge: {
    borderColor: colors.amber,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
  },
  createdBadge: {
    borderColor: colors.green,
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
  },
  originBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  modifiedText: {
    color: colors.amber,
  },
  createdText: {
    color: colors.green,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: radii.sm,
    backgroundColor: colors.brandDeep,
  },
  downloadBtnText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '600',
  },
});
