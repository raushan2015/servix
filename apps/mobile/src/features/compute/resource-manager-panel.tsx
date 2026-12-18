// Author: RAUSHAN KUMAR CHAUDHARY
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '@/components/card';
import { Button } from '@/components/button';
import { Switch } from '@/components/switch';
import { TextField } from '@/components/text-field';
import { t } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';
import { useResourceManager } from './api/use-resource-manager';
import { useSaveResourcePolicy } from './api/use-save-resource-policy';
import { actionLabels, pressureLabels, resourceFields, toggleTarget } from './resource-fields';
import { usePolicyField } from './use-policy-field';

export function ResourceManagerPanel({ serverId, editable }: { serverId: string; editable: boolean }) {
  const query = useResourceManager(serverId);
  const save = useSaveResourcePolicy(serverId);
  const data = query.data;
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(false);
  const [draft, setDraft] = usePolicyField(String(data?.policy.revision), data?.policy);
  if (!data || !draft) return <Text style={styles.meta}>{query.isError ? t('Resource manager unavailable') : t('Loading…')}</Text>;
  const sample = data.sample;
  const invalid = resourceFields.some(([key, , min, max]) => !Number.isInteger(draft[key]) || draft[key] < min || draft[key] > max);
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.policy);
  const disabled = !editable || save.isPending;
  return (
    <Card>
      <View style={styles.stack}>
        <Text style={styles.heading}>{t('Resource manager')}</Text>
        <Text style={styles.body}>{data.policy.enabled ? t('Automatic') : t('Monitor only')} · {t(pressureLabels[data.pressure])}{data.quiet ? ' · ' + t('Quiet period') : ''}</Text>
        {sample && <>
          <Text style={styles.body}>{t('CPU')} {sample.cpuPct}% · {t('Available RAM')} {sample.availableMiB} MiB</Text>
          <Text style={styles.meta}>{t('I/O pressure')} {sample.ioPressure == null ? '—' : sample.ioPressure + '%'} · {t('Memory pressure')} {sample.memoryPressure == null ? '—' : sample.memoryPressure + '%'}</Text>
        </>}
        {query.isError && <Text style={styles.error}>{t('Resource manager unavailable')}</Text>}
        {data.issues.length > 0 && <Text style={styles.error}>{t('Check these resources')} · {data.issues.join(', ')}</Text>}
        <Button variant="secondary" label={t('Top CPU and memory users')} onPress={() => setTop(!top)} />
        {top && data.processes.map(p => <Text key={p.pid} style={styles.body}>{p.name} · PID {p.pid} · {p.cpuPct}% · {Math.round(p.rss / 1048576)} MiB RSS</Text>)}
        <Button variant="secondary" label={t('Resource limits and scheduling')} onPress={() => setOpen(!open)} />
        {open && <>
          <Switch disabled={disabled} label={t('Enable automatic resource management')} value={draft.enabled} onValueChange={enabled => setDraft({ ...draft, enabled })} />
          <Text style={styles.meta}>{t('Only selected services slow down under pressure. Servix restores their limits after recovery.')}</Text>
          {resourceFields.map(([key, label, min, max]) => (
            <TextField key={key} label={t(label)} hint={min + '–' + max} keyboardType="number-pad" editable={!disabled}
              value={String(draft[key] || '')} onChangeText={v => { if (/^\d{0,7}$/.test(v)) setDraft({ ...draft, [key]: Number(v) }); }} />
          ))}
          <Text style={styles.heading}>{t('Background services')}</Text>
          {!data.units.length && <Text style={styles.meta}>{t('No eligible runners or batch services')}</Text>}
          {data.units.map(u => <Switch key={u.name} disabled={disabled} label={u.name}
            description={!u.available ? t('Unavailable') : u.limited ? t('Limits applied') : ''}
            value={draft.units.includes(u.name)} onValueChange={() => setDraft({ ...draft, units: toggleTarget(draft.units, u.name) })} />)}
          <Switch disabled={disabled} label={t('Delay one-time automations tagged low-traffic until the server is quiet')}
            value={draft.deferTagged} onValueChange={deferTagged => setDraft({ ...draft, deferTagged })} />
          <Text style={styles.heading}>{t('Development app sleep')}</Text>
          <Text style={styles.meta}>{t('Use only stateless development containers. Add the Docker label servix.wake=22000:8080 and route requests through 127.0.0.1:22000. Servix stops idle apps and starts them on the next connection.')}</Text>
          {data.apps.map(a => <Switch key={a.id} disabled={disabled} label={a.name + ' · ' + (a.port || '—')}
            description={a.sleeping ? t('App asleep') : a.listening ? t('Listening') : ''}
            value={draft.apps.includes(a.id)} onValueChange={() => setDraft({ ...draft, apps: toggleTarget(draft.apps, a.id) })} />)}
          {editable && <>
            <Button disabled={!dirty || invalid || query.isError} loading={save.isPending} label={t('Save policy')} onPress={() => save.mutate(draft)} />
            {dirty && <Button variant="ghost" disabled={save.isPending} label={t('Discard changes')} onPress={() => setDraft(data.policy)} />}
            {save.isError && <Text style={styles.error}>{save.error.message}</Text>}
            {save.isSuccess && !dirty && <Text style={styles.meta}>{t('Saved')}</Text>}
          </>}
        </>}
        {data.events.length > 0 && <Text style={styles.heading}>{t('Recent actions')}</Text>}
        {data.events.map((e, i) => <Text key={i} style={styles.meta}>{new Date(e.at).toLocaleString()} · {t(actionLabels[e.action])} · {e.target}</Text>)}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  heading: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  body: { color: colors.ink2, fontSize: 14 },
  meta: { color: colors.muted, fontSize: 13 },
  error: { color: colors.amber, fontSize: 13 },
});
