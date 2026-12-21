// Author: RAUSHAN KUMAR CHAUDHARY
import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCurrentServer } from '@/features/servers/server-context';
import { appFetch } from '@/lib/app-fetch';
import { t } from '@/lib/i18n';
import { getServerToken } from '@/lib/servers';
import { colors, spacing } from '@/lib/theme';
import { fileDownloadUrl } from './api/file-download-url';
import { MediaVideo } from './media-video';

type MediaSource = { uri: string; headers?: Record<string, string> };

export function MediaViewer({ name, path, type, onClose }: {
  name: string;
  path: string;
  type: 'image' | 'video';
  onClose: () => void;
}) {
  const { serverId, server, activePeerId } = useCurrentServer();
  const url = fileDownloadUrl(server.address, activePeerId, path, true);
  const [source, setSource] = useState<MediaSource>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    const load = async () => {
      const token = await getServerToken(serverId);
      if (controller.signal.aborted) return;
      const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
      if (Platform.OS !== 'web') {
        setSource({ uri: url, headers });
        return;
      }
      // Browser media tags cannot attach a bearer header. Keep the token out of the URL.
      const response = await appFetch(url, { headers, credentials: 'omit', signal: controller.signal });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setSource({ uri: objectUrl });
    };
    void load().catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, serverId]);

  return (
    <Modal visible onRequestClose={onClose} animationType="fade" presentationStyle="fullScreen">
      <SafeAreaView style={styles.screen}>
        <View style={styles.header}>
          <Text numberOfLines={1} style={styles.name}>{name}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Close preview')} onPress={onClose} style={styles.close}>
            <X size={22} color={colors.white} />
          </Pressable>
        </View>
        <View style={styles.content}>
          {failed ? (
            <Text accessibilityRole="alert" style={styles.error}>{t('This file could not be previewed. Try downloading it instead.')}</Text>
          ) : !source ? (
            <ActivityIndicator color={colors.white} />
          ) : type === 'video' ? (
            <MediaVideo source={source} onError={() => setFailed(true)} />
          ) : (
            <Image testID="file-image" accessibilityLabel={name} source={source} cachePolicy="none" contentFit="contain" style={StyleSheet.absoluteFill} onError={() => setFailed(true)} />
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.topbar },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  name: { flex: 1, color: colors.white, fontWeight: '600', fontSize: 16 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.app },
  error: { color: colors.ink, textAlign: 'center', padding: spacing.lg },
});
