// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/card';
import { Button } from '@/components/button';
import { Switch } from '@/components/switch';
import { t } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';
import { advice, buildStatus } from './build-status';
import { useBuildSetup } from './use-build-setup';

export function BuildsPanel({ serverId }: { serverId: string }) {
  const { view, open, setOpen, projects, list, selected, select, toggle, submit, save, failed } = useBuildSetup(serverId);
  if (!view) return <Text style={styles.body}>{failed ? t('GitHub builds unavailable') : t('Loading…')}</Text>;
  const enabled = view.settings.enabled;
  return (
    <Card>
      <View style={styles.stack}>
        <Text style={styles.heading}>{t('GitHub builds')}</Text>
        <Text style={styles.body}>{t(buildStatus(view))}</Text>
        <Text style={styles.body}>{t('Run GitHub checks on this server. Servix adjusts speed to keep your apps responsive.')}</Text>
        {enabled && <Text style={styles.body}>{view.repository ?? (view.settings.repositories.length === 1 ? t('1 project selected') : t('{count} projects selected', { count: view.settings.repositories.length }))}
          {view.lastChecked && ' · ' + t('Last checked {time}', { time: new Date(view.lastChecked).toLocaleTimeString() })}</Text>}
        {view.issue && <Text style={styles.error}>{t(advice[view.issue])}</Text>}
        {failed && <Text style={styles.error}>{t('GitHub builds unavailable')}</Text>}
        {open ? <>
          <Text style={styles.heading}>{t('Choose trusted projects')}</Text>
          <Text style={styles.body}>{t('Only choose projects whose workflows you trust. Public projects can receive outside contributions.')}</Text>
          {list.length > 0 && list.length <= 50 && <Button variant="ghost" disabled={save.isPending} label={selected.length ? t('Clear selection') : t('Select all')}
            onPress={() => select(selected.length ? [] : list.map(p => p.name))} />}
          {projects.isPending ? <Text style={styles.body}>{t('Finding your projects…')}</Text> : projects.isError || !list.length ?
            <Button variant="secondary" label={t(advice.github) + ' ' + t('Retry')} onPress={() => void projects.refetch()} /> :
            list.map(p => <Switch key={p.name} disabled={save.isPending} label={p.name} description={p.private ? '' : t('Public')}
              value={selected.includes(p.name)} onValueChange={() => toggle(p.name)} />)}
          <Text style={styles.body}>{selected.length === 1 ? t('1 project selected') : selected.length > 50 ? t('Choose up to 50 projects.') : t('{count} projects selected', { count: selected.length })}</Text>
          <Text style={styles.body}>{t('Servix will prepare a clean machine for each build. Workflows must already use a Servix runner.')}</Text>
          {view.needsDefaults && <Text style={styles.body}>{t('This also enables resource sharing with automatic limits. No other servers are connected.')}</Text>}
          {view.legacy && <Text style={styles.body}>{t('Servix will test the new setup before switching off your previous runner.')}</Text>}
          <Button loading={save.isPending} disabled={failed || !selected.length || selected.length > 50 || projects.isError || projects.isPending}
            label={view.legacy ? t('Switch to Servix') : enabled ? t('Save changes') : t('Turn on builds')} onPress={() => submit(true)} />
          <Button variant="ghost" disabled={save.isPending} label={t('Cancel')} onPress={() => setOpen(false)} />
        </> : <>
          {view.issue !== 'unsupported' && <Button disabled={failed || save.isPending} label={enabled ? t('Change projects') : t('Choose projects')} onPress={() => setOpen(true)} />}
          {enabled && <Button variant="secondary" loading={save.isPending} label={t('Stop new builds')} onPress={() => submit(false)} />}
        </>}
        {save.isError && <Text style={styles.error}>{save.error.message}</Text>}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  heading: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  body: { color: colors.ink2, fontSize: 14 },
  error: { color: colors.amber, fontSize: 13 },
});
