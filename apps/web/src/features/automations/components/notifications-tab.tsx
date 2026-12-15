// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationNotificationChannel, AutomationNotificationRule } from '@servix/types';
import { Bell, Save } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '@/features/server/settings/components/btn';
import { t } from '@/lib/i18n';
import type { NotificationRuleInput } from '../api/actions/use-save-notification-rule';

const INPUT = 'h-[2rem] rounded-[0.38rem] border border-line-strong bg-field px-[0.55rem] text-[0.76rem] text-white focus:border-brand focus:outline-none disabled:opacity-55';

const DEFAULT_RULE: NotificationRuleInput = {
  enabled: true,
  onFailure: true,
  onTimeout: true,
  onSuccess: false,
  onRecovery: true,
  consecutiveFailures: 1,
  cooldownMin: 15,
  quietHoursStart: null,
  quietHoursEnd: null,
  channels: ['in_app'],
};

export function NotificationsTab({
  automationId,
  rule,
  disabled,
  saving,
  onSave,
}: {
  automationId: string;
  rule: AutomationNotificationRule | null;
  disabled: boolean;
  saving: boolean;
  onSave: (input: NotificationRuleInput) => void;
}) {
  const baseline: NotificationRuleInput = rule
    ? {
        enabled: rule.enabled,
        onFailure: rule.onFailure,
        onTimeout: rule.onTimeout,
        onSuccess: rule.onSuccess,
        onRecovery: rule.onRecovery,
        consecutiveFailures: rule.consecutiveFailures,
        cooldownMin: rule.cooldownMin,
        quietHoursStart: rule.quietHoursStart,
        quietHoursEnd: rule.quietHoursEnd,
        channels: rule.channels,
      }
    : DEFAULT_RULE;

  const [state, setState] = useState<{ key: string; data: NotificationRuleInput }>({
    key: `${automationId}:${JSON.stringify(baseline)}`,
    data: baseline,
  });
  const key = `${automationId}:${JSON.stringify(baseline)}`;
  const form = state.key === key ? state.data : baseline;
  const set = (patch: Partial<NotificationRuleInput>) => setState({ key, data: { ...form, ...patch } });

  const toggleChannel = (ch: AutomationNotificationChannel) => {
    const has = form.channels.includes(ch);
    const next = has ? form.channels.filter((c) => c !== ch) : [...form.channels, ch];
    if (next.length > 0) set({ channels: next });
  };

  const channelOptions: { id: AutomationNotificationChannel; label: string; hint: string }[] = [
    { id: 'in_app', label: t('In-app Notification Bell'), hint: t('Visible in the top bar for server admins') },
    { id: 'email', label: t('Email (SMTP / Worker queue)'), hint: t('Delivered asynchronously via BullMQ') },
    { id: 'telegram', label: t('Telegram'), hint: t('Sent to admins with Telegram connected') },
  ];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-[0.85rem]">
      <div className="mx-auto max-w-[46rem] space-y-[0.75rem] rounded-[0.5rem] border border-line bg-panel-2/60 p-[0.85rem]">
        <div className="flex flex-wrap items-center justify-between gap-[0.5rem] border-b border-line-soft pb-[0.6rem]">
          <div>
            <h3 className="flex items-center gap-[0.4rem] text-[0.82rem] font-semibold text-white">
              <Bell className="h-[0.95rem] w-[0.95rem] text-purple" /> {t('Run Alerts & Notifications')}
            </h3>
            <p className="mt-[0.12rem] text-[0.7rem] text-muted">
              {t('Notifications include run status, exit code, duration and a deep link. Raw logs and secret values are never sent.')}
            </p>
          </div>
          <div className="flex items-center gap-[0.5rem]">
            <Toggle checked={form.enabled} disabled={disabled} onChange={(enabled) => set({ enabled })} label={t('Enable notifications')} />
            {!disabled && (
              <Btn
                variant="primary"
                size="sm"
                disabled={saving}
                icon={<Save className="h-[0.78rem] w-[0.78rem]" />}
                onClick={() => onSave(form)}
              >
                {saving ? t('Saving...') : t('Save Rules')}
              </Btn>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-[0.55rem] sm:grid-cols-2">
          {[
            { k: 'onFailure' as const, label: t('Notify on failure'), desc: t('Non-zero exit code') },
            { k: 'onTimeout' as const, label: t('Notify on timeout / interruption'), desc: t('Timed out or host reboot interrupted') },
            { k: 'onRecovery' as const, label: t('Notify on recovery'), desc: t('First success after failing streak') },
            { k: 'onSuccess' as const, label: t('Notify on every success'), desc: t('Optional confirmation for critical jobs') },
          ].map((item) => (
            <div key={item.k} className="flex items-center justify-between gap-[0.5rem] rounded-[0.42rem] border border-line-soft bg-panel p-[0.55rem]">
              <div>
                <div className="text-[0.74rem] font-medium text-white">{item.label}</div>
                <div className="text-[0.66rem] text-muted">{item.desc}</div>
              </div>
              <Toggle checked={form[item.k]} disabled={disabled || !form.enabled} onChange={(v) => set({ [item.k]: v })} label={item.label} />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-[0.55rem] sm:grid-cols-4">
          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('After N failures')}</span>
            <input
              type="number"
              min={1}
              max={20}
              disabled={disabled || !form.enabled}
              value={form.consecutiveFailures}
              onChange={(e) => set({ consecutiveFailures: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })}
              className={`${INPUT} w-full`}
            />
          </label>
          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Cooldown (min)')}</span>
            <input
              type="number"
              min={0}
              max={1440}
              disabled={disabled || !form.enabled}
              value={form.cooldownMin}
              onChange={(e) => set({ cooldownMin: Math.min(1440, Math.max(0, Number(e.target.value) || 0)) })}
              className={`${INPUT} w-full`}
            />
          </label>
          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Quiet hours start')}</span>
            <input
              type="time"
              disabled={disabled || !form.enabled}
              value={form.quietHoursStart ?? ''}
              onChange={(e) => set({ quietHoursStart: e.target.value || null })}
              className={`${INPUT} w-full [color-scheme:dark]`}
            />
          </label>
          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Quiet hours end')}</span>
            <input
              type="time"
              disabled={disabled || !form.enabled}
              value={form.quietHoursEnd ?? ''}
              onChange={(e) => set({ quietHoursEnd: e.target.value || null })}
              className={`${INPUT} w-full [color-scheme:dark]`}
            />
          </label>
        </div>

        <div className="space-y-[0.4rem] border-t border-line-soft pt-[0.6rem]">
          <span className="block text-[0.72rem] font-medium text-ink">{t('Delivery channels')}</span>
          <div className="grid grid-cols-1 gap-[0.45rem] sm:grid-cols-3">
            {channelOptions.map((ch) => {
              const checked = form.channels.includes(ch.id);
              return (
                <label
                  key={ch.id}
                  aria-label={ch.label}
                  className={`flex cursor-pointer items-start gap-[0.45rem] rounded-[0.4rem] border p-[0.55rem] ${
                    checked ? 'border-purple/70 bg-purple/10' : 'border-line-soft bg-panel'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={disabled || !form.enabled}
                    checked={checked}
                    onChange={() => toggleChannel(ch.id)}
                    className="mt-[0.15rem] accent-purple"
                  />
                  <span>
                    <span className="block text-[0.74rem] font-medium text-white">{ch.label}</span>
                    <span className="block text-[0.66rem] text-muted">{ch.hint}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
