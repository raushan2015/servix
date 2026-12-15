// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Cloud, Coffee, ExternalLink, Globe, LogOut, Shield, UserCheck } from 'lucide-react-native';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useMe } from './api/queries';
import { useUpdateProfile } from './api/actions/use-update-profile';
import { AppHeader } from '@/components/app-header';
import { Card } from '@/components/card';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { ConfirmSheet } from '@/components/confirm-sheet';
import { useCurrentServer } from '@/features/servers/server-context';
import { signOutServer } from '@/lib/auth';
import { clearServerQueries } from '@/lib/query-cache';
import { openBuyMeACoffee } from '@/lib/external-links';
import { LANGUAGES, LANGUAGE_CODES, t, useLanguage } from '@/lib/i18n';
import { colors, radii, spacing } from '@/lib/theme';

export function ProfileView() {
  const router = useRouter();
  const qc = useQueryClient();
  const { server, serverId } = useCurrentServer();
  const { language, setLanguage } = useLanguage();
  const meQuery = useMe(serverId);
  const updateProfile = useUpdateProfile(serverId);

  const me = meQuery.data;
  const [editedName, setEditedName] = useState<string | null>(null);
  const name = editedName ?? me?.user.name ?? '';
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const currentLangLabel = LANGUAGES[me?.user.language ?? language] ?? LANGUAGES.en;

  const handleSaveName = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      await updateProfile.mutateAsync({ name: trimmed });
    } catch {
      // Mutation error state is handled by updateProfile.error
    }
  };

  const handleSelectLanguage = async (code: string) => {
    setLanguage(code);
    setLanguageSheetOpen(false);
    try {
      await updateProfile.mutateAsync({ language: code });
    } catch {
      // Mutation error state is handled by updateProfile.error
    }
  };

  const handleOpenProfile = async (tab?: 'techshan') => {
    await WebBrowser.openBrowserAsync(`${server.address.replace(/\/+$/, '')}/profile${tab ? '?tab=techshan' : ''}`);
  };

  const handleOpenDataDeletion = async () => {
    await WebBrowser.openBrowserAsync('https://techshan.app/data-deletion');
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutServer(serverId);
      await clearServerQueries(qc, serverId);
      setConfirmSignOut(false);
      router.replace(`/${serverId}/sign-in`);
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <View style={styles.screen}>
      <AppHeader activeNav="profile" title={t('Profile')} subtitle={server.name} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('Profile')}</Text>
        <Text style={styles.subtitle}>
          {me?.user.email ?? ''} · {me?.role ?? ''}
        </Text>
      </View>

      <Section title={t('Personal Details')}>
        <Card style={styles.formCard}>
          <TextField
            label={t('Name')}
            value={name}
            onChangeText={setEditedName}
            placeholder={t('Your name')}
          />
          <Button
            label={t('Save Changes')}
            variant="primary"
            loading={updateProfile.isPending}
            disabled={!name.trim() || name.trim() === me?.user.name}
            icon={<UserCheck size={16} color={colors.white} />}
            onPress={() => void handleSaveName()}
          />
        </Card>
      </Section>

      <Section title={t('Preferences & Security')}>
        <Card padded={false} style={styles.listCard}>
          <ListRow
            title={t('Language')}
            subtitle={currentLangLabel}
            leading={<Globe size={18} color={colors.brand2} />}
            borderBottom
            onPress={() => setLanguageSheetOpen(true)}
          />
          <ListRow
            title={t('TECHSHAN Account & Mobile Sync')}
            subtitle={t('Optional')}
            leading={<Cloud size={18} color={colors.brand2} />}
            trailing={<ExternalLink size={15} color={colors.muted} />}
            borderBottom
            onPress={() => void handleOpenProfile('techshan')}
          />
          <ListRow
            title={t('Sessions')}
            subtitle={t('Review and revoke active sessions in the web panel')}
            leading={<Shield size={18} color={colors.green} />}
            trailing={<ExternalLink size={15} color={colors.muted} />}
            borderBottom
            onPress={() => void handleOpenProfile()}
          />
          <ListRow
            title={t('Buy Me a Coffee')}
            subtitle={t('Support Servix development')}
            leading={<Coffee size={18} color={colors.amber} />}
            trailing={<ExternalLink size={15} color={colors.muted} />}
            onPress={() => void openBuyMeACoffee()}
          />
        </Card>
      </Section>

      <Section title={t('Account Removal')}>
        <Card padded={false} style={styles.listCard}>
          <View style={styles.noteCard}>
            <Text style={styles.noteText}>
              {t('Accounts on this self-hosted server are managed by the server owner under Settings › Members in the web panel.')}
            </Text>
          </View>
          <ListRow
            title={t('Data Deletion')}
            subtitle={t('View instructions to delete your account and data')}
            trailing={<ExternalLink size={15} color={colors.muted} />}
            onPress={() => void handleOpenDataDeletion()}
          />
        </Card>
      </Section>

      <Button
        label={t('Sign out')}
        variant="danger"
        icon={<LogOut size={16} color={colors.white} />}
        onPress={() => setConfirmSignOut(true)}
      />

      <Sheet
        visible={languageSheetOpen}
        onClose={() => setLanguageSheetOpen(false)}
        title={t('Language')}
      >
        <View style={styles.languageList}>
          {LANGUAGE_CODES.map((code, idx) => (
            <ListRow
              key={code}
              title={LANGUAGES[code] ?? code}
              subtitle={code}
              borderBottom={idx < LANGUAGE_CODES.length - 1}
              onPress={() => void handleSelectLanguage(code)}
            />
          ))}
        </View>
      </Sheet>

      <ConfirmSheet
        visible={confirmSignOut}
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => void handleSignOut()}
        title={t('Sign out of this server?')}
        message={t('Your bearer token and cached data for this server will be cleared from this device.')}
        confirmLabel={t('Sign out')}
        danger
        loading={signingOut}
      />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: 36,
  },
  header: {
    gap: 2,
  },
  title: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 22,
  },
  subtitle: {
    color: colors.muted,
    fontFamily: 'monospace',
    fontSize: 12,
  },
  formCard: {
    gap: spacing.md,
  },
  listCard: {
    overflow: 'hidden',
  },
  noteCard: {
    backgroundColor: colors.panel2,
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  noteText: {
    color: colors.ink2,
    fontSize: 13,
    lineHeight: 19,
  },
  languageList: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
});
