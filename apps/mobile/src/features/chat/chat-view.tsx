// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Activity,
  ArrowUp,
  Bot,
  Box,
  Camera,
  ClipboardPaste,
  Cpu,
  Database,
  File as FileIcon,
  FileText,
  Folder,
  HardDrive,
  History,
  Layers,
  MessageSquare,
  MessageSquarePlus,
  Monitor,
  Network,
  Package,
  Paperclip,
  Play,
  Plus,
  RefreshCw,
  Send,
  ServerCog,
  Shield,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
} from 'lucide-react-native';
import { CHAT_MAX_ATTACHMENT_BYTES, CHAT_MAX_ATTACHMENTS } from '@servix/validation';
import { useRouter } from 'expo-router';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon-button';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { Skeleton } from '@/components/skeleton';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { useFileList, useFileRoots } from '@/features/server-files/api/queries';
import { useCurrentServer } from '@/features/servers/server-context';
import { readFromClipboard } from '@/lib/clipboard';
import { bytes, dateTime } from '@/lib/format';
import { t, tk } from '@/lib/i18n';
import { getServerToken } from '@/lib/servers';
import { colors, radii, spacing } from '@/lib/theme';
import { useCreateChat } from './api/actions/use-create-chat';
import { useDecideChatStep } from './api/actions/use-decide-chat-step';
import {
  downloadChatAttachment,
  useSendChatMessage,
  type QueuedChatAttachment,
} from './api/actions/use-send-chat-message';
import { useStopChatReply } from './api/actions/use-stop-chat-reply';
import { useChat, useChatModels, useChats } from './api/queries';
import { ChatMessageCard } from './components/chat-message-card';

const PROMPT_SUGGESTIONS = [
  tk('Show server status and resource usage'),
  tk('List all running Docker containers'),
  tk('Create a new container for Immich'),
  tk('Check disk usage and clean up'),
  tk('Create a Debian 13 virtual machine'),
  tk('Is anything failing? Check the services and the last hour of the system log.'),
] as const;

type ChatMode = 'chat' | 'tools' | 'history';

export function ChatView() {
  const { serverId, activePeerId } = useCurrentServer();
  return <ChatWorkspace key={`${serverId}::${activePeerId ?? 'local'}`} />;
}

function ChatWorkspace() {
  const router = useRouter();
  const { server, serverId, activePeer, isRemotePeer, hasScope } = useCurrentServer();
  const meQuery = useMe(serverId);
  const canChat =
    (!meQuery.data || hasPermission(meQuery.data, 'server:manage')) &&
    (!isRemotePeer || (Boolean(activePeer?.supportsRemoteAdmin) && hasScope('ai:chat')));

  const [mode, setMode] = useState<ChatMode>('chat');
  const [pickedChatId, setPickedChatId] = useState<string | null>(null);
  const [conversationsOpen, setConversationsOpen] = useState(false);
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const [browsePath, setBrowsePath] = useState<string>('');
  const [snippetName, setSnippetName] = useState('snippet.txt');
  const [queuedAttachments, setQueuedAttachments] = useState<QueuedChatAttachment[]>([]);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [optimisticText, setOptimisticText] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getServerToken(serverId).then((token) => {
      if (!cancelled) setAuthToken(token);
    });
    return () => {
      cancelled = true;
    };
  }, [serverId]);

  const chatsQuery = useChats(serverId);
  const modelsQuery = useChatModels(serverId);
  const createChat = useCreateChat(serverId);
  const fileRootsQuery = useFileRoots(attachSheetOpen ? serverId : '');
  const activeBrowsePath = browsePath || fileRootsQuery.data?.[0]?.path || '';
  const fileListQuery = useFileList(attachSheetOpen ? serverId : '', attachSheetOpen ? activeBrowsePath : '');

  const chats = chatsQuery.data ?? [];
  const selectedChatId = pickedChatId ?? chats[0]?.id ?? null;

  const chatQuery = useChat(serverId, selectedChatId);
  const sendMessage = useSendChatMessage(serverId, selectedChatId ?? '');
  const decideStep = useDecideChatStep(serverId, selectedChatId ?? '');
  const stopReply = useStopChatReply(serverId, selectedChatId ?? '');

  const activeChat = chatQuery.data;
  const pendingMessage = activeChat?.messages.find((m) => m.status === 'pending');
  const noAgent = modelsQuery.isSuccess && modelsQuery.data.length === 0;

  const queueItem = (item: QueuedChatAttachment) => {
    if (item.size > CHAT_MAX_ATTACHMENT_BYTES) {
      setSendError(
        t('"{name}" exceeds the {max} limit.', {
          name: item.name,
          max: bytes(CHAT_MAX_ATTACHMENT_BYTES),
        }),
      );
      return;
    }
    setQueuedAttachments((prev) => {
      if (prev.length >= CHAT_MAX_ATTACHMENTS) {
        setSendError(
          t('Up to {count} files can be attached per message.', { count: CHAT_MAX_ATTACHMENTS }),
        );
        return prev;
      }
      return [...prev, item];
    });
  };

  const handlePickWebFiles = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = () => {
      const picked = Array.from(input.files ?? []);
      input.remove();
      for (const file of picked) {
        queueItem({
          id: `${Date.now()}-${Math.random()}`,
          kind: 'web-file',
          name: file.name || 'attachment',
          size: file.size,
          mimeType: file.type || 'application/octet-stream',
          file,
        });
      }
      if (picked.length > 0) setAttachSheetOpen(false);
    };
    input.click();
  };

  const handleAttachClipboard = async () => {
    const clip = await readFromClipboard({ allowPrompt: true });
    if (!clip.text) {
      setSendError(t('Clipboard is empty or unreadable.'));
      return;
    }
    const cleanName = snippetName.trim() || 'snippet.txt';
    const size = new TextEncoder().encode(clip.text).byteLength;
    queueItem({
      id: `${Date.now()}-${Math.random()}`,
      kind: 'text-snippet',
      name: cleanName,
      size,
      text: clip.text,
    });
    setAttachSheetOpen(false);
  };

  const handleSend = async (textToSend?: string) => {
    const content = (textToSend ?? draft).trim();
    const attachmentsToSend = textToSend !== undefined ? [] : queuedAttachments;
    if ((!content && attachmentsToSend.length === 0) || sendMessage.isPending || createChat.isPending) {
      return;
    }
    if (textToSend === undefined) {
      setDraft('');
      setQueuedAttachments([]);
    }
    setSendError(null);
    const optimisticLabel =
      content ||
      attachmentsToSend.map((a) => a.name).join(', ');
    setOptimisticText(optimisticLabel);
    setMode('chat');

    try {
      let targetChatId = selectedChatId;
      if (!targetChatId) {
        const created = await createChat.mutateAsync();
        targetChatId = created.id;
        setPickedChatId(created.id);
      }
      await sendMessage.mutateAsync({
        chatId: targetChatId,
        content,
        attachments: attachmentsToSend,
      });
    } catch (err) {
      setSendError(err instanceof Error ? err.message : t('Could not send message.'));
    } finally {
      setOptimisticText(null);
    }
  };

  const handleNewChat = async () => {
    setSendError(null);
    try {
      const created = await createChat.mutateAsync();
      setPickedChatId(created.id);
      setConversationsOpen(false);
      setMode('chat');
    } catch (err) {
      setSendError(err instanceof Error ? err.message : t('Could not start a new conversation.'));
    }
  };

  if (!canChat) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="chat" title={t('AI Chat')} />
        <View style={styles.centered}>
          <EmptyState
            title={t('Access restricted')}
            description={t('AI Chat requires the server:manage permission.')}
          />
        </View>
      </View>
    );
  }

  const categoryTiles = [
    {
      key: 'system',
      title: t('System'),
      sub: t('Check status, logs, update'),
      icon: <Cpu size={16} color={colors.brand2} />,
      prompt: t('Show server status, CPU, memory, and check for system updates.'),
    },
    {
      key: 'docker',
      title: t('Docker'),
      sub: t('Manage containers, images, compose'),
      icon: <Layers size={16} color={colors.blue} />,
      prompt: t('Which containers are running, and how much memory does each use?'),
    },
    {
      key: 'vm',
      title: t('VM'),
      sub: t('Manage virtual machines (KVM)'),
      icon: <Monitor size={16} color={colors.cyan} />,
      prompt: t('List all virtual machines and their current resource allocation.'),
    },
    {
      key: 'files',
      title: t('Files'),
      sub: t('Browse, edit, move, backup'),
      icon: <Folder size={16} color={colors.amber} />,
      prompt: t('Find the largest files and directories under /var and /srv.'),
    },
    {
      key: 'disk',
      title: t('Disk'),
      sub: t('Check storage, partitions, mount'),
      icon: <HardDrive size={16} color={colors.green} />,
      prompt: t('How full are the disks, and what takes the most space?'),
    },
    {
      key: 'services',
      title: t('Services'),
      sub: t('Control services, start/stop, logs'),
      icon: <ServerCog size={16} color={colors.purple} />,
      prompt: t('Is anything failing? Check the services and the last hour of the system log.'),
    },
  ];

  const toolGroups = [
    {
      title: t('Server Management'),
      items: [
        {
          label: t('System Info'),
          icon: <Cpu size={15} color={colors.brand2} />,
          onPress: () => void handleSend(t('Show full system information and uptime')),
        },
        {
          label: t('Services'),
          icon: <ServerCog size={15} color={colors.green} />,
          onPress: () => router.push(`/${serverId}/settings/services` as never),
        },
        {
          label: t('Processes'),
          icon: <Activity size={15} color={colors.cyan} />,
          onPress: () => void handleSend(t('Show top 10 processes by CPU and memory usage')),
        },
        {
          label: t('Logs'),
          icon: <FileText size={15} color={colors.ink2} />,
          onPress: () => void handleSend(t('Show recent system errors from journalctl')),
        },
        {
          label: t('Update System'),
          icon: <RefreshCw size={15} color={colors.brand2} />,
          onPress: () => void handleSend(t('Check for available OS package updates')),
        },
        {
          label: t('Packages'),
          icon: <Package size={15} color={colors.amber} />,
          onPress: () => void handleSend(t('List upgradable packages on this server')),
        },
        {
          label: t('Users & Groups'),
          icon: <Users size={15} color={colors.purple} />,
          onPress: () => void handleSend(t('List human user accounts and sudo members')),
        },
        {
          label: t('Firewall (UFW)'),
          icon: <Shield size={15} color={colors.green} />,
          onPress: () => void handleSend(t('Check firewall status and open ports')),
        },
      ],
    },
    {
      title: t('Docker'),
      items: [
        {
          label: t('List Containers'),
          icon: <Box size={15} color={colors.brand2} />,
          onPress: () => router.push(`/${serverId}/docker` as never),
        },
        {
          label: t('Create Container'),
          icon: <Plus size={15} color={colors.purple} />,
          onPress: () => void handleSend(t('Help me create a new Docker container')),
        },
        {
          label: t('Images'),
          icon: <Layers size={15} color={colors.cyan} />,
          onPress: () => void handleSend(t('List all Docker images and their sizes')),
        },
        {
          label: t('Compose'),
          icon: <FileText size={15} color={colors.amber} />,
          onPress: () => void handleSend(t('List active Docker Compose stacks')),
        },
        {
          label: t('Volumes'),
          icon: <Database size={15} color={colors.green} />,
          onPress: () => void handleSend(t('List Docker volumes and disk usage')),
        },
        {
          label: t('Networks'),
          icon: <Network size={15} color={colors.purple} />,
          onPress: () => void handleSend(t('List Docker networks and connected containers')),
        },
        {
          label: t('Logs'),
          icon: <FileText size={15} color={colors.ink2} />,
          onPress: () => void handleSend(t('Check recent logs of running Docker containers')),
        },
        {
          label: t('Prune'),
          icon: <Trash2 size={15} color={colors.red} />,
          onPress: () => void handleSend(t('Show how much space Docker prune would reclaim')),
        },
      ],
    },
    {
      title: t('Virtual Machine (KVM)'),
      items: [
        {
          label: t('List VMs'),
          icon: <Monitor size={15} color={colors.cyan} />,
          onPress: () => router.push(`/${serverId}/vms` as never),
        },
        {
          label: t('Create VM'),
          icon: <Plus size={15} color={colors.purple} />,
          onPress: () => void handleSend(t('Help me create a new KVM virtual machine')),
        },
        {
          label: t('Snapshots'),
          icon: <Camera size={15} color={colors.brand2} />,
          onPress: () => void handleSend(t('List all VM snapshots')),
        },
        {
          label: t('Manage VMs'),
          icon: <Play size={15} color={colors.green} />,
          onPress: () => router.push(`/${serverId}/vms` as never),
        },
      ],
    },
    {
      title: t('Storage & Files'),
      items: [
        {
          label: t('File Manager'),
          icon: <Folder size={15} color={colors.amber} />,
          onPress: () => router.push(`/${serverId}/files` as never),
        },
        {
          label: t('Disk Config'),
          icon: <HardDrive size={15} color={colors.brand2} />,
          onPress: () => router.push(`/${serverId}/storage` as never),
        },
        {
          label: t('Mounts'),
          icon: <Database size={15} color={colors.green} />,
          onPress: () => void handleSend(t('List all mounted filesystems and usage')),
        },
        {
          label: t('Backup'),
          icon: <Shield size={15} color={colors.purple} />,
          onPress: () => void handleSend(t('Check backup status and snapshots')),
        },
      ],
    },
  ];

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <AppHeader
        activeNav="chat"
        title={activeChat?.title ?? t('AI Agent')}
        subtitle={server.name}
        badge={
          <View style={styles.botHeaderBadge}>
            <Bot size={15} color={colors.purple} />
          </View>
        }
        rightSlot={
          <IconButton
            icon={<MessageSquarePlus size={16} color={colors.ink} />}
            label={t('New conversation')}
            disabled={createChat.isPending}
            onPress={() => void handleNewChat()}
          />
        }
      />

      {/* Mode Switcher Bar: Chat | Tools | History */}
      <View style={styles.modeBar}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('chat')}
          style={[styles.modeBtn, mode === 'chat' && styles.modeBtnActive]}
        >
          <MessageSquare size={13} color={mode === 'chat' ? colors.white : colors.ink2} />
          <Text style={[styles.modeBtnText, mode === 'chat' && styles.modeBtnTextActive]}>
            {t('Chat')}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('tools')}
          style={[styles.modeBtn, mode === 'tools' && styles.modeBtnActive]}
        >
          <Wrench size={13} color={mode === 'tools' ? colors.white : colors.ink2} />
          <Text style={[styles.modeBtnText, mode === 'tools' && styles.modeBtnTextActive]}>
            {t('Tools')}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('history')}
          style={[styles.modeBtn, mode === 'history' && styles.modeBtnActive]}
        >
          <History size={13} color={mode === 'history' ? colors.white : colors.ink2} />
          <Text style={[styles.modeBtnText, mode === 'history' && styles.modeBtnTextActive]}>
            {t('History')} ({chats.length})
          </Text>
        </Pressable>
      </View>

      <RemotePeerBanner />

      {noAgent ? (
        <View style={styles.warningBanner}>
          <Text style={styles.warningText}>
            {t(
              'No AI agent is signed in on this server yet, so nobody can answer. Install one and sign in under AI Agents in the web panel.',
            )}
          </Text>
        </View>
      ) : null}

      {mode === 'tools' ? (
        <ScrollView contentContainerStyle={styles.toolsContent} keyboardShouldPersistTaps="handled">
          {toolGroups.map((group) => (
            <Card key={group.title} style={styles.toolGroupCard}>
              <Text style={styles.toolGroupTitle}>{group.title}</Text>
              <View style={styles.toolGrid}>
                {group.items.map((item) => (
                  <Pressable
                    key={item.label}
                    accessibilityRole="button"
                    onPress={item.onPress}
                    style={styles.toolTile}
                  >
                    {item.icon}
                    <Text style={styles.toolTileLabel} numberOfLines={2}>
                      {item.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Card>
          ))}
        </ScrollView>
      ) : mode === 'history' ? (
        <ScrollView contentContainerStyle={styles.toolsContent} keyboardShouldPersistTaps="handled">
          <Card padded={false}>
            {chats.length === 0 ? (
              <View style={styles.emptyPad}>
                <Text style={styles.mutedText}>{t('No conversations yet.')}</Text>
              </View>
            ) : (
              chats.map((item, idx) => (
                <ListRow
                  key={item.id}
                  title={item.title}
                  subtitle={item.preview || dateTime(item.lastMessageAt)}
                  borderBottom={idx < chats.length - 1}
                  onPress={() => {
                    setPickedChatId(item.id);
                    setMode('chat');
                  }}
                />
              ))
            )}
          </Card>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.messagesContent} keyboardShouldPersistTaps="handled">
          {sendError ? (
            <View style={styles.sendErrorBanner}>
              <Text style={styles.sendErrorText}>{sendError}</Text>
            </View>
          ) : null}
          {chatQuery.isLoading && selectedChatId && !optimisticText ? (
            <View style={styles.skeletonWrap}>
              <Skeleton height={64} />
              <Skeleton height={96} />
            </View>
          ) : (activeChat && activeChat.messages.length > 0) || optimisticText ? (
            <>
              {(activeChat?.messages ?? []).map((message) => (
                <ChatMessageCard
                  key={message.id}
                  message={message}
                  chatId={activeChat?.id ?? selectedChatId ?? undefined}
                  serverAddress={server.address}
                  authToken={authToken}
                  isRemotePeer={isRemotePeer}
                  deciding={decideStep.isPending}
                  onDownloadAttachment={(att) => {
                    const targetId = activeChat?.id ?? selectedChatId;
                    if (!targetId) return;
                    setSendError(null);
                    void downloadChatAttachment(serverId, server.address, targetId, att, isRemotePeer).catch(
                      (err: unknown) =>
                        setSendError(err instanceof Error ? err.message : t('Download failed')),
                    );
                  }}
                  onDecide={(messageId, stepId, allow) => {
                    setSendError(null);
                    decideStep.mutate(
                      {
                        chatId: activeChat?.id ?? selectedChatId ?? '',
                        messageId,
                        stepId,
                        allow,
                      },
                      {
                        onError: (err) =>
                          setSendError(
                            err instanceof Error ? err.message : t('Could not submit approval.'),
                          ),
                      },
                    );
                  }}
                />
              ))}
              {optimisticText ? (
                <View style={styles.optimisticWrap}>
                  <View style={styles.optimisticBubble}>
                    <Text style={styles.optimisticUserText}>{optimisticText}</Text>
                  </View>
                  <Text style={styles.optimisticThinking}>{t('Sending to AI assistant…')}</Text>
                </View>
              ) : null}
            </>
          ) : (
            <View style={styles.welcomeWrap}>
              {/* AI Agent Hero Header */}
              <View style={styles.agentHero}>
                <View style={styles.robotGlowCircle}>
                  <Bot size={28} color={colors.brand2} />
                </View>
                <Text style={styles.agentHeroTitle}>{t('Servix AI Agent')}</Text>
                <Text style={styles.agentHeroSub}>
                  {t('Your intelligent server assistant')}
                </Text>
                <View style={styles.connectedPill}>
                  <View style={styles.connectedDot} />
                  <Text style={styles.connectedText}>
                    {t('Connected to: {name}', {
                      name: isRemotePeer ? (activePeer?.displayName ?? server.name) : server.name,
                    })}
                  </Text>
                </View>
              </View>

              {/* 2x3 Category Quick Tiles */}
              <View style={styles.categoryGrid}>
                {categoryTiles.map((cat) => (
                  <Pressable
                    key={cat.key}
                    accessibilityRole="button"
                    onPress={() => setDraft(cat.prompt)}
                    style={styles.categoryTile}
                  >
                    {cat.icon}
                    <Text style={styles.categoryTitle}>{cat.title}</Text>
                    <Text style={styles.categorySub} numberOfLines={2}>
                      {cat.sub}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Try asking... suggestions */}
              <Text style={styles.tryAskingTitle}>{t('Try asking...')}</Text>
              <View style={styles.suggestions}>
                {PROMPT_SUGGESTIONS.map((prompt) => (
                  <Pressable
                    key={prompt}
                    disabled={noAgent || sendMessage.isPending}
                    onPress={() => void handleSend(t(prompt))}
                    style={({ pressed }) => [
                      styles.suggestionCard,
                      pressed && styles.suggestionPressed,
                    ]}
                  >
                    <Sparkles size={13} color={colors.purple} />
                    <Text style={styles.suggestionText}>{t(prompt)}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      )}

      {/* Queued attachments strip */}
      {queuedAttachments.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.queuedBar}
        >
          {queuedAttachments.map((att) => (
            <View key={att.id} style={styles.queuedChip}>
              <FileText size={12} color={colors.brand2} />
              <Text style={styles.queuedName} numberOfLines={1}>
                {att.name}
              </Text>
              <Text style={styles.queuedSize}>{bytes(att.size)}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Remove {name}', { name: att.name })}
                onPress={() =>
                  setQueuedAttachments((prev) => prev.filter((item) => item.id !== att.id))
                }
              >
                <X size={13} color={colors.ink2} />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {/* Bottom Composer Bar */}
      <View style={styles.composerBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Conversations')}
          onPress={() => setConversationsOpen(true)}
          style={styles.plusBtn}
        >
          <Plus size={16} color={colors.ink2} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Attach file or image')}
          disabled={noAgent || sendMessage.isPending}
          onPress={() => {
            setSendError(null);
            setAttachSheetOpen(true);
          }}
          style={styles.plusBtn}
        >
          <Paperclip size={15} color={colors.ink2} />
        </Pressable>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={t('Ask anything about your server...')}
          placeholderTextColor={colors.muted}
          multiline
          editable={!noAgent}
          style={styles.composerInput}
          accessibilityLabel={t('Message')}
        />
        {pendingMessage ? (
          <IconButton
            icon={<Square size={14} color={colors.red} />}
            label={t('Stop reply')}
            variant="danger"
            onPress={() => stopReply.mutate(pendingMessage.id)}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Send message')}
            disabled={(!draft.trim() && queuedAttachments.length === 0) || sendMessage.isPending || noAgent}
            onPress={() => void handleSend()}
            style={[
              styles.sendBtn,
              ((!draft.trim() && queuedAttachments.length === 0) ||
                sendMessage.isPending ||
                noAgent) &&
                styles.sendBtnDisabled,
            ]}
          >
            <Send size={14} color={colors.white} />
          </Pressable>
        )}
      </View>

      <Sheet
        visible={attachSheetOpen}
        onClose={() => setAttachSheetOpen(false)}
        title={t('Attach to Chat')}
      >
        <View style={styles.attachSheetBody}>
          {Platform.OS === 'web' && !isRemotePeer ? (
            <Button
              label={t('Choose images or files from device')}
              icon={<Upload size={15} color={colors.white} />}
              onPress={handlePickWebFiles}
            />
          ) : null}

          {!isRemotePeer ? (
            <View style={styles.attachSection}>
              <Text style={styles.attachSectionTitle}>{t('Paste clipboard as file')}</Text>
              <View style={styles.snippetRow}>
                <TextInput
                  value={snippetName}
                  onChangeText={setSnippetName}
                  placeholder="snippet.txt"
                  placeholderTextColor={colors.muted}
                  style={styles.snippetInput}
                  accessibilityLabel={t('Attachment file name')}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleAttachClipboard()}
                  style={styles.clipBtn}
                >
                  <ClipboardPaste size={14} color={colors.white} />
                  <Text style={styles.clipBtnText}>{t('Paste & attach')}</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={styles.attachSection}>
            <View style={styles.browserHeader}>
              <Text style={styles.attachSectionTitle} numberOfLines={1}>
                {t('Attach file from server')}: {activeBrowsePath || '/'}
              </Text>
              {activeBrowsePath &&
              !(fileRootsQuery.data ?? []).some((r) => r.path === activeBrowsePath) ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    const parent = activeBrowsePath.split('/').slice(0, -1).join('/') || '/';
                    setBrowsePath(parent);
                  }}
                  style={styles.upBtn}
                >
                  <ArrowUp size={13} color={colors.ink} />
                  <Text style={styles.upBtnText}>{t('Up')}</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.conversationSheetList}>
              {(fileListQuery.data ?? []).slice(0, 40).map((entry, idx, arr) => (
                <ListRow
                  key={entry.path}
                  title={entry.name}
                  subtitle={entry.type === 'dir' ? t('Folder') : bytes(entry.size)}
                  leading={
                    entry.type === 'dir' ? (
                      <Folder size={15} color={colors.amber} />
                    ) : (
                      <FileIcon size={15} color={colors.brand2} />
                    )
                  }
                  borderBottom={idx < arr.length - 1}
                  onPress={() => {
                    if (entry.type === 'dir') {
                      setBrowsePath(entry.path);
                      return;
                    }
                    queueItem({
                      id: `${Date.now()}-${Math.random()}`,
                      kind: 'server-file',
                      name: entry.name,
                      size: entry.size,
                      path: entry.path,
                    });
                    setAttachSheetOpen(false);
                  }}
                />
              ))}
              {!fileListQuery.isLoading && (fileListQuery.data ?? []).length === 0 ? (
                <View style={styles.emptyPad}>
                  <Text style={styles.mutedText}>{t('This folder is empty.')}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </Sheet>

      <Sheet
        visible={conversationsOpen}
        onClose={() => setConversationsOpen(false)}
        title={t('Conversations')}
      >
        <View style={styles.conversationSheetList}>
          {chats.map((item) => (
            <ListRow
              key={item.id}
              title={item.title}
              subtitle={item.preview || dateTime(item.lastMessageAt)}
              onPress={() => {
                setPickedChatId(item.id);
                setConversationsOpen(false);
                setMode('chat');
              }}
            />
          ))}
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  centered: {
    flex: 1,
    backgroundColor: colors.app,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  botHeaderBadge: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    backgroundColor: '#1f1642',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBar: {
    flexDirection: 'row',
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    backgroundColor: colors.topbar,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 6,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 5,
    borderRadius: radii.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
  },
  modeBtnActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  modeBtnText: {
    color: colors.ink2,
    fontSize: 11,
    fontWeight: '600',
  },
  modeBtnTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
  warningBanner: {
    marginHorizontal: spacing.sm,
    marginTop: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.amber,
  },
  warningText: {
    color: colors.amber,
    fontSize: 11,
    lineHeight: 15,
  },
  messagesContent: {
    padding: spacing.sm,
    gap: spacing.sm,
    paddingBottom: 20,
  },
  toolsContent: {
    padding: spacing.sm,
    gap: spacing.sm,
    paddingBottom: 24,
  },
  toolGroupCard: {
    gap: spacing.xs,
  },
  toolGroupTitle: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  toolGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  toolTile: {
    width: '23%',
    flexGrow: 1,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  toolTileLabel: {
    color: colors.ink,
    fontSize: 9.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  skeletonWrap: {
    gap: spacing.sm,
  },
  welcomeWrap: {
    gap: spacing.sm,
  },
  agentHero: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
    gap: 4,
  },
  robotGlowCircle: {
    width: 52,
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: '#1a143b',
    borderWidth: 1.5,
    borderColor: colors.purple,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  agentHeroTitle: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  agentHeroSub: {
    color: colors.ink2,
    fontSize: 11,
  },
  connectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0c261d',
    borderWidth: 1,
    borderColor: '#166534',
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginTop: 2,
  },
  connectedDot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.green,
  },
  connectedText: {
    color: colors.green,
    fontSize: 10,
    fontWeight: '600',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  categoryTile: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: colors.panel,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.sm,
    alignItems: 'center',
    gap: 3,
  },
  categoryTitle: {
    color: colors.white,
    fontSize: 11.5,
    fontWeight: '700',
  },
  categorySub: {
    color: colors.muted,
    fontSize: 9.5,
    textAlign: 'center',
    lineHeight: 12,
  },
  tryAskingTitle: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  suggestions: {
    gap: 6,
  },
  suggestionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
  },
  suggestionPressed: {
    borderColor: colors.purple,
  },
  suggestionText: {
    flex: 1,
    color: colors.ink,
    fontSize: 11.5,
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.panel,
  },
  plusBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    minHeight: 34,
    maxHeight: 84,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.line,
    color: colors.ink,
    fontSize: 12,
  },
  sendBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.purpleDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
  conversationSheetList: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  emptyPad: {
    padding: spacing.md,
  },
  sendErrorBanner: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderColor: colors.red,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  sendErrorText: {
    color: colors.red,
    fontSize: 12,
  },
  optimisticWrap: {
    gap: spacing.xs,
    alignItems: 'flex-end',
  },
  optimisticBubble: {
    backgroundColor: colors.brand,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    maxWidth: '85%',
  },
  optimisticUserText: {
    color: colors.white,
    fontSize: 13,
  },
  optimisticThinking: {
    color: colors.muted,
    fontSize: 11.5,
    alignSelf: 'flex-start',
  },
  mutedText: {
    color: colors.muted,
    fontSize: 11.5,
  },
  queuedBar: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.topbar,
  },
  queuedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 200,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.panel2,
  },
  queuedName: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  queuedSize: {
    color: colors.muted,
    fontSize: 10,
  },
  attachSheetBody: {
    gap: spacing.md,
  },
  attachSection: {
    gap: spacing.xs,
  },
  attachSectionTitle: {
    color: colors.ink2,
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  snippetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  snippetInput: {
    flex: 1,
    height: 36,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.field,
    color: colors.ink,
    fontSize: 12,
  },
  clipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.brandDeep,
  },
  clipBtnText: {
    color: colors.white,
    fontSize: 11.5,
    fontWeight: '600',
  },
  browserHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  upBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.panel2,
  },
  upBtnText: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
  },
});
