// Author: RAUSHAN KUMAR CHAUDHARY
import React from 'react';
import { Text, View } from 'react-native';
import { t } from '@/lib/i18n';
import { useMobileComputePlans } from '../api/queries';
import { planState } from './model';
import { ui } from './styles';
import { useComputeAccess } from './use-compute-access';

export function RecentTasks({ compact = false }: { compact?: boolean }) {
  const { serverId, allowed } = useComputeAccess();
  const read = allowed('compute:workloads:read');
  const plans = useMobileComputePlans(serverId, 20, read);
  return <View style={ui.card}>
    <Text style={ui.heading}>{t('Recent tasks')}</Text>
    {!read || plans.isError ? <Text style={ui.body}>{t('Task history unavailable')}</Text> :
      !plans.data?.length ? <Text style={ui.body}>{plans.isPending ? t('Loading…') : t('No recent tasks.')}</Text> :
      plans.data.slice(0, compact ? 3 : undefined).map(plan => <View key={plan.id} style={ui.item}>
        <View style={ui.line}><Text style={ui.bold}>{plan.name}</Text>
          <Text style={plan.state === 'completed' ? ui.good : ui.body}>{planState(plan, t)}</Text>
        </View>
        <Text style={ui.hint}>{new Date(plan.completedAt ?? plan.createdAt).toLocaleString()}</Text>
      </View>)}
  </View>;
}
