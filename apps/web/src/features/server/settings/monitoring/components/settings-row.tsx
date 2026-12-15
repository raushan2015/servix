// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Panel } from '../../components/panel';
import { Mail, MessageSquare, AlertCircle, Trash2, Edit2, Play, Plus, Check, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { AlertRule, MonitoringOverviewData, NotificationChannel } from '@servix/types';
import { Toggle } from '@/components/form/toggle';
import { Dialog } from '@/components/form/dialog';
import { StatusDot } from '@servix/ui';
import { Btn } from '../../components/btn';
import { useFeedback } from '../../use-feedback';
import { useDeleteChannel } from '../api/actions/use-delete-channel';
import { useDeleteRule } from '../api/actions/use-delete-rule';
import { useSaveChannel } from '../api/actions/use-save-channel';
import { useSaveRule } from '../api/actions/use-save-rule';
import { useTestChannel } from '../api/actions/use-test-channel';
import { t } from '@/lib/i18n';

const CHANNELS: NotificationChannel['channel'][] = ['Email', 'Slack', 'Discord', 'Telegram', 'Push (Web)'];
/** What a rule can watch, with the condition and threshold that make sense for it. */
const METRIC_INFO: Record<string, { label: string; condition: string; threshold: string; hint: string; state?: boolean }> = {
  CPU: { get label() { return t('CPU usage'); }, condition: '>', threshold: '80%', get hint() { return t('Percent of all cores.'); } },
  Memory: { get label() { return t('Memory usage'); }, condition: '>', threshold: '85%', get hint() { return t('Percent of RAM in use.'); } },
  Swap: { get label() { return t('Swap usage'); }, condition: '>', threshold: '50%', get hint() { return t('Percent of swap in use.'); } },
  Load: { get label() { return t('Load average'); }, condition: '>', threshold: '8', get hint() { return t('The 1-minute load average (compare with the number of cores).'); } },
  Disk: { get label() { return t('Root file system'); }, condition: '>', threshold: '85%', get hint() { return t('Percent of the root file system in use.'); } },
  Filesystem: { get label() { return t('Fullest file system'); }, condition: '>', threshold: '90%', get hint() { return t('The fullest mounted disk, whichever it is.'); } },
  Temperature: { get label() { return t('CPU temperature'); }, condition: '>', threshold: '85', get hint() { return t('Degrees Celsius; needs a temperature sensor.'); } },
  Certificate: { get label() { return t('Certificate expiry'); }, condition: '<', threshold: '14', get hint() { return t('Days left on the certificate that expires first.'); } },
  Service: { get label() { return t('Service failed'); }, condition: '=', threshold: 'Down', get hint() { return t('Fires while any service has failed — or name one service as the threshold.'); }, state: true },
  Container: { get label() { return t('Container exited'); }, condition: '=', threshold: 'Exited', get hint() { return t('Fires while any Docker container has exited.'); }, state: true },
  Backup: { get label() { return t('Backup job failed'); }, condition: '=', threshold: 'Failed', get hint() { return t('Fires while a backup job’s last run failed (off-site copy included).'); }, state: true },
  SMART: { get label() { return t('Drive failing'); }, condition: '=', threshold: 'Failing', get hint() { return t('Fires while a drive fails its SMART health check.'); }, state: true },
};
const METRICS = Object.keys(METRIC_INFO) as AlertRule['metric'][];

export function SettingsRow({
  channels,
  rules,
}: {
  channels: MonitoringOverviewData['notificationChannels'];
  rules: MonitoringOverviewData['alertRules'];
}) {
  const fb = useFeedback();
  const router = useRouter();
  const saveChannel = useSaveChannel();
  const deleteChannel = useDeleteChannel();
  const testChannel = useTestChannel();
  const saveRule = useSaveRule();
  const deleteRule = useDeleteRule();

  const [editingChannel, setEditingChannel] = useState<NotificationChannel | null>(null);
  const [editingRule, setEditingRule] = useState<AlertRule | null>(null);
  const [confirm, setConfirm] = useState<{ kind: 'channel' | 'rule'; id: string } | null>(null);

  return (
    <div className="grid grid-cols-2 gap-[0.8rem]">
      {editingChannel && (
        <ChannelDialog
          channel={editingChannel}
          onClose={() => setEditingChannel(null)}
          onSave={(c) =>
            saveChannel.mutate(c, {
              onSuccess: () => {
                fb.setNotice(t('Channel saved'));
                setEditingChannel(null);
              },
              onError: (e: Error) => fb.setError(e.message || t('Could not save the channel')),
            })
          }
        />
      )}
      {editingRule && (
        <RuleDialog
          rule={editingRule}
          onClose={() => setEditingRule(null)}
          onSave={(r) =>
            saveRule.mutate(r, {
              onSuccess: () => {
                fb.setNotice(t('Rule saved'));
                setEditingRule(null);
              },
              onError: (e: Error) => fb.setError(e.message || t('Could not save the rule')),
            })
          }
        />
      )}

      <Panel
        icon={Mail}
        title={t('Notification Channels')}
        compact
        actions={
          <button
            className="bg-white/5 border border-line rounded px-3 py-1 text-sm"
            onClick={() => setEditingChannel({ id: '', channel: 'Slack', status: 'Enabled', details: '' })}
          >
            {t('Manage Channels')}
          </button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-ink-2">
                <th className="font-medium p-3">{t('Channel')}</th>
                <th className="font-medium p-3">{t('Status')}</th>
                <th className="font-medium p-3">{t('Details')}</th>
                <th className="font-medium p-3">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {channels.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-ink-2">
                    {t('No notification channels configured — add one with Manage Channels.')}
                  </td>
                </tr>
              )}
              {channels.map((c) => (
                <tr key={c.id} className="border-b border-line/50 hover:bg-white/[0.02]">
                  <td className="p-3 flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-ink-2" />
                    <span>{c.channel}</span>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-1.5">
                      <StatusDot color={c.status === 'Enabled' ? '#22c55e' : '#ef4444'} />
                      <span className={c.status === 'Enabled' ? 'text-green-400' : 'text-red-400'}>{c.status}</span>
                    </div>
                  </td>
                  <td className="max-w-[150px] truncate p-3 text-ink-2">{c.details}</td>
                  <td className="p-3">
                    {confirm?.kind === 'channel' && confirm.id === c.id ? (
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-ink-2">{t('Delete?')}</span>
                        <button
                          aria-label={t('Confirm')}
                          className="rounded border border-red/40 bg-red/10 p-1 text-red"
                          onClick={() =>
                            deleteChannel.mutate(c.id, {
                              onSuccess: () => setConfirm(null),
                              onError: (e: Error) => fb.setError(e.message || t('Could not delete')),
                            })
                          }
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button aria-label={t('Cancel')} className="rounded border border-line p-1" onClick={() => setConfirm(null)}>
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button aria-label={t('Edit')} className="rounded p-1 hover:bg-white/10" onClick={() => setEditingChannel({ ...c })}>
                          <Edit2 className="h-4 w-4 text-ink-2" />
                        </button>
                        <button
                          aria-label={t('Test')}
                          className="rounded p-1 hover:bg-white/10"
                          onClick={() =>
                            testChannel.mutate(c.id, {
                              onSuccess: (r) => (r.ok ? fb.setNotice(r.message) : fb.setError(r.message)),
                              onError: (e: Error) => fb.setError(e.message || t('Test failed')),
                            })
                          }
                        >
                          <Play className="h-4 w-4 text-ink-2" />
                        </button>
                        <button aria-label={t('Delete')} className="rounded p-1 hover:bg-red-500/20" onClick={() => setConfirm({ kind: 'channel', id: c.id })}>
                          <Trash2 className="h-4 w-4 text-red-400" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel
        icon={AlertCircle}
        title={t('Alert Rules')}
        compact
        actions={
          <button
            className="flex items-center gap-1 rounded border border-line bg-white/5 px-3 py-1 text-sm"
            onClick={() => setEditingRule({ id: '', ruleName: '', metric: 'CPU', condition: '>', threshold: '80%', duration: '5 min', active: true })}
          >
            <Plus className="h-4 w-4" /> {t('Add Rule')}
          </button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-ink-2">
                <th className="font-medium p-3">{t('Rule Name')}</th>
                <th className="font-medium p-3">{t('Metric')}</th>
                <th className="font-medium p-3">{t('Condition')}</th>
                <th className="font-medium p-3">{t('Threshold')}</th>
                <th className="font-medium p-3">{t('Duration')}</th>
                <th className="font-medium p-3">{t('Status')}</th>
                <th className="font-medium p-3">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id} className="border-b border-line/50 hover:bg-white/[0.02]">
                  <td className="p-3">{r.ruleName}</td>
                  <td className="p-3">{r.metric}</td>
                  <td className="p-3">{r.condition}</td>
                  <td className="p-3">{r.threshold}</td>
                  <td className="p-3 text-ink-2">{r.duration}</td>
                  <td className="p-3">
                    <Toggle
                      checked={r.active}
                      onChange={() =>
                        saveRule.mutate(
                          { ...r, active: !r.active },
                          {
                            onSuccess: () => fb.setNotice(r.active ? t('Rule paused') : t('Rule active')),
                            onError: (e: Error) => fb.setError(e.message || t('Could not change the rule')),
                          },
                        )
                      }
                      label={t('Toggle')}
                    />
                  </td>
                  <td className="p-3">
                    {confirm?.kind === 'rule' && confirm.id === r.id ? (
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-ink-2">{t('Delete?')}</span>
                        <button
                          aria-label={t('Confirm')}
                          className="rounded border border-red/40 bg-red/10 p-1 text-red"
                          onClick={() =>
                            deleteRule.mutate(r.id, {
                              onSuccess: () => setConfirm(null),
                              onError: (e: Error) => fb.setError(e.message || t('Could not delete')),
                            })
                          }
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button aria-label={t('Cancel')} className="rounded border border-line p-1" onClick={() => setConfirm(null)}>
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button aria-label={t('Edit')} className="rounded p-1 hover:bg-white/10" onClick={() => setEditingRule({ ...r })}>
                          <Edit2 className="h-4 w-4 text-ink-2" />
                        </button>
                        <button aria-label={t('Open in services')} className="rounded p-1 hover:bg-white/10" onClick={() => router.push('/server/settings/services')}>
                          <AlertCircle className="h-4 w-4 text-ink-2" />
                        </button>
                        <button aria-label={t('Delete')} className="rounded p-1 hover:bg-red-500/20" onClick={() => setConfirm({ kind: 'rule', id: r.id })}>
                          <Trash2 className="h-4 w-4 text-red-400" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function ChannelDialog({ channel, onClose, onSave }: { channel: NotificationChannel; onClose: () => void; onSave: (c: NotificationChannel) => void }) {
  const [draft, setDraft] = useState(channel);
  return (
    <Dialog
      title={channel.id ? t('Edit {channel}', { channel: channel.channel }) : t('Add Notification Channel')}
      subtitle={t('Alerts are posted to this URL when a rule fires. Test sends a real message.')}
      width="34rem"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose}>{t('Cancel')}</Btn>
          <Btn variant="primary" onClick={() => onSave(draft)}>
            {t('Save')}
          </Btn>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <label className="text-sm text-ink-2">
          {t('Channel')}
          <select
            value={draft.channel}
            onChange={(e) => setDraft({ ...draft, channel: e.target.value as NotificationChannel['channel'] })}
            className="mt-1 flex h-[2.1rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-2 text-sm text-white"
          >
            {CHANNELS.map((c) => (
              <option key={c}>{t(c)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-ink-2">
          {draft.channel === 'Email' ? t('Mail server or address') : draft.channel === 'Push (Web)' ? t('Push URL') : t('Webhook URL')}
          <input
            value={draft.details === 'Not configured' ? '' : draft.details}
            onChange={(e) => setDraft({ ...draft, details: e.target.value })}
            placeholder={draft.channel === 'Email' ? 'smtp://user:password@smtp.example.com:587?to=you@example.com' : draft.channel === 'Push (Web)' ? 'https://ntfy.sh/my-server-alerts' : draft.channel === 'Telegram' ? 'https://api.telegram.org/bot<token>/sendMessage?chat_id=<chat id>' : 'https://hooks.slack.com/services/…'}
            className="mt-1 flex h-[2.1rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-2 font-mono text-xs text-white"
          />
        </label>
        <p className="text-xs text-ink-2">
          {draft.channel === 'Slack' || draft.channel === 'Discord'
            ? t('Paste the {channel} incoming-webhook URL.', { channel: draft.channel })
            : draft.channel === 'Telegram'
              ? t('Format: https://api.telegram.org/bot<token>/sendMessage?chat_id=<chat id>')
              : draft.channel === 'Email'
                ? t('Your mail provider’s SMTP server: smtp://user:password@host:587?to=you@example.com (smtps:// for port 465; add &from=… when the user name is not an address; several recipients separated by commas). Or just an address, when this server has its own mail system (sendmail). The password is stored on the server and never shown again.')
                : t('An ntfy topic (https://ntfy.sh/my-topic — install the ntfy app and subscribe to the topic) or a Gotify message URL (https://gotify.example.com/message?token=…). Any other https URL receives each alert as JSON.')}
        </p>
        <div className="flex items-center gap-3 text-sm text-ink-2">
          <Toggle checked={draft.status === 'Enabled'} onChange={(on) => setDraft({ ...draft, status: on ? 'Enabled' : 'Disabled' })} label={t('Enabled')} />
          {draft.status === 'Enabled' ? t('Enabled') : t('Disabled')}
        </div>
      </div>
    </Dialog>
  );
}

function RuleDialog({ rule, onClose, onSave }: { rule: AlertRule; onClose: () => void; onSave: (r: AlertRule) => void }) {
  const [draft, setDraft] = useState(rule);
  return (
    <Dialog
      title={rule.id ? t('Edit {ruleName}', { ruleName: rule.ruleName }) : t('Add Alert Rule')}
      subtitle={t('Checked on the server every 30 seconds; an alert is sent when the condition has held for the whole duration.')}
      width="34rem"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose}>{t('Cancel')}</Btn>
          <Btn variant="primary" onClick={() => onSave(draft)}>
            {t('Save')}
          </Btn>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <label className="text-sm text-ink-2">
          {t('Rule name')}
          <input
            value={draft.ruleName}
            onChange={(e) => setDraft({ ...draft, ruleName: e.target.value })}
            placeholder={t('High CPU Usage')}
            className="mt-1 flex h-[2.1rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-2 text-sm text-white"
          />
        </label>
        <div className="flex gap-3">
          <label className="flex-1 text-sm text-ink-2">
            {t('Metric')}
            <select
              value={draft.metric}
              onChange={(e) => {
                // A new metric brings the condition and threshold that fit it.
                const info = METRIC_INFO[e.target.value]!;
                setDraft({ ...draft, metric: e.target.value as AlertRule['metric'], condition: info.condition, threshold: info.threshold });
              }}
              className="mt-1 flex h-[2.1rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-2 text-sm text-white"
            >
              {METRICS.map((m) => (
                <option key={m} value={m}>{METRIC_INFO[m]!.label}</option>
              ))}
            </select>
          </label>
          <label className="w-[6rem] text-sm text-ink-2">
            {t('Condition')}
            <select
              value={draft.condition}
              disabled={METRIC_INFO[draft.metric]?.state}
              onChange={(e) => setDraft({ ...draft, condition: e.target.value })}
              className="mt-1 flex h-[2.1rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-2 text-sm text-white disabled:opacity-50"
            >
              {['>', '>=', '<', '<=', '='].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="w-[7rem] text-sm text-ink-2">
            {t('Threshold')}
            <input
              value={draft.threshold}
              onChange={(e) => setDraft({ ...draft, threshold: e.target.value })}
              placeholder={METRIC_INFO[draft.metric]?.threshold ?? '80%'}
              disabled={METRIC_INFO[draft.metric]?.state && draft.metric !== 'Service'}
              className="mt-1 flex h-[2.1rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-2 text-sm text-white disabled:opacity-50"
            />
          </label>
          <label className="w-[7rem] text-sm text-ink-2">
            {t('Duration')}
            <select
              value={draft.duration}
              onChange={(e) => setDraft({ ...draft, duration: e.target.value })}
              className="mt-1 flex h-[2.1rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-2 text-sm text-white"
            >
              {['1 min', '5 min', '15 min', '1 hour'].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-xs text-ink-2">{METRIC_INFO[draft.metric]?.hint}</p>
      </div>
    </Dialog>
  );
}
