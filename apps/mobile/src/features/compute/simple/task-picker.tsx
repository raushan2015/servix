// Author: RAUSHAN KUMAR CHAUDHARY
import { ChevronDown, ChevronUp, FlaskConical } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { t } from '@/lib/i18n';
import { colors } from '@/lib/theme';
import { useMobileSubmitLogicalPlan } from '../api/actions';
import { usePreviewPlan } from '../api/use-preview-plan';
import { BuildsPanel } from '../builds-panel';
import { type AdminPage, type Example, examples, exampleSpec, previewText, planState } from './model';
import { Options } from './options';
import { RecentTasks } from './recent-tasks';
import { ui } from './styles';
import { useComputeAccess } from './use-compute-access';

export function TaskPicker({ open }: { open: (id: AdminPage) => void }) {
  const { serverId, builds, allowed } = useComputeAccess();
  const [expanded, setExpanded] = useState(false);
  const [task, choose] = useState<Example>('image_processing');
  const [local, setLocal] = useState(false);
  const preview = usePreviewPlan(serverId);
  const submit = useMobileSubmitLogicalPlan(serverId);
  const busy = preview.isPending || submit.isPending;
  const labels = examples(t);
  const spec = exampleSpec(task, t('Sample · {name}', { name: labels[task] }), 24, local, false);
  const Arrow = expanded ? ChevronUp : ChevronDown;
  function reset() { preview.reset(); submit.reset(); }
  return <>
    {builds && <BuildsPanel serverId={serverId} />}
    {allowed('compute:assistance:monitor') && <View style={ui.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={t('Run a quick test')}
        style={[ui.line, { minHeight: 44 }]} onPress={() => setExpanded(!expanded)}>
        <FlaskConical size={22} color={colors.brand2} />
        <Text style={[ui.heading, { flex: 1 }]}>{t('Run a quick test')}</Text>
        <Arrow size={20} color={colors.ink2} />
      </Pressable>
      <Text style={ui.body}>{t('See how Servix runs a task using built-in examples. Your files stay untouched.')}</Text>
      {expanded && <View style={ui.item}>
        <Text style={ui.bold}>{t('Choose a test')}</Text>
        <Options labels={labels} value={task} choose={id => { reset(); choose(id); }} disabled={busy} />
        <Text style={ui.bold}>{t('Where should it run?')}</Text>
        <Options labels={{ auto: t('Automatic'), local: t('This server only') }} value={local ? 'local' : 'auto'}
          choose={id => { reset(); setLocal(id === 'local'); }} disabled={busy} />
        {!local && <Text style={ui.hint}>{t('Servix can use connected servers when they can help.')}</Text>}
        {preview.data && !submit.data && <Text accessibilityLiveRegion="polite" style={ui.body}>{previewText(preview.data, t)}</Text>}
        {submit.data && <Text accessibilityLiveRegion="polite" style={ui.body}>{submit.data.name} · {planState(submit.data, t)}</Text>}
        {(preview.error || submit.error) && <Text style={ui.warn}>{(preview.error ?? submit.error)?.message}</Text>}
        <Button label={t('Preview plan')} variant={preview.data?.compatible ? 'secondary' : 'primary'} disabled={busy}
          loading={preview.isPending} onPress={() => { reset(); preview.mutate(spec); }} />
        {allowed('compute:plans:manage') && preview.data?.compatible && !submit.isSuccess &&
          <Button label={t('Start test')} loading={submit.isPending} disabled={busy}
            onPress={() => submit.mutate({ ...spec, executeSynchronously: true })} />}
      </View>}
    </View>}
    <RecentTasks />
    {allowed('compute:workloads:read') && <Button label={t('Manage tasks')} variant="secondary" onPress={() => open('workloads')} />}
  </>;
}
