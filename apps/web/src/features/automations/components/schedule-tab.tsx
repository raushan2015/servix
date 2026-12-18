// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type {
  AutomationCapabilities,
  AutomationCatchUpPolicy,
  AutomationOverlapPolicy,
  AutomationPolicy,
  AutomationTrigger,
  AutomationTriggerType,
} from '@servix/types';
import { CRON_PRESETS, describeCron, isValidCron, nextCronWall, parseCron } from '@servix/validation';
import { CalendarClock, Clock, Info } from 'lucide-react';
import { useMemo } from 'react';
import { Toggle } from '@/components/form/toggle';
import { VisualScheduleEditor } from '@/features/server/settings/jobs/components/visual-schedule-editor';
import { t } from '@/lib/i18n';

const INPUT = 'h-[2rem] rounded-[0.38rem] border border-line-strong bg-field px-[0.55rem] text-[0.76rem] text-white focus:border-brand focus:outline-none disabled:opacity-55';

function computeClientNextRuns(trigger: AutomationTrigger, count = 5): string[] {
  if (trigger.type === 'one_time' && trigger.runAt) {
    const ts = Date.parse(trigger.runAt);
    return Number.isFinite(ts) && ts > Date.now() ? [new Date(ts).toLocaleString()] : [];
  }
  if (trigger.type !== 'cron' || !trigger.expression || !isValidCron(trigger.expression)) return [];
  try {
    const parsed = parseCron(trigger.expression);
    if (parsed.reboot) return [];
    const results: string[] = [];
    let cur = new Date();
    for (let i = 0; i < count; i++) {
      const next = nextCronWall(parsed, {
        year: cur.getFullYear(),
        month: cur.getMonth() + 1,
        day: cur.getDate(),
        hour: cur.getHours(),
        minute: cur.getMinutes(),
      });
      if (!next) break;
      const d = new Date(next.year, next.month - 1, next.day, next.hour, next.minute);
      results.push(d.toLocaleString());
      cur = new Date(d.getTime() + 60_000);
    }
    return results;
  } catch {
    return [];
  }
}

export function ScheduleTab({
  lowTraffic, onLowTrafficChange,
  trigger,
  policy,
  capabilities,
  disabled,
  onTriggerChange,
  onPolicyChange,
}: {
  trigger: AutomationTrigger;
  policy: AutomationPolicy;
  capabilities: AutomationCapabilities | undefined;
  disabled: boolean;
  lowTraffic: boolean;
  onLowTrafficChange: (on: boolean) => void;
  onTriggerChange: (next: AutomationTrigger) => void;
  onPolicyChange: (next: AutomationPolicy) => void;
}) {
  const triggerTypes: { id: AutomationTriggerType; label: string }[] = [
    { id: 'manual', label: t('Manual only') },
    { id: 'cron', label: t('Recurring (Schedule)') },
    { id: 'one_time', label: t('One-time') },
    { id: 'boot', label: t('On boot') },
  ];

  const expr = trigger.expression ?? '0 2 * * *';
  const validCron = trigger.type !== 'cron' || isValidCron(expr);
  const nextRuns = useMemo(() => computeClientNextRuns(trigger, 5), [trigger]);
  const description = useMemo(() => {
    if (trigger.type === 'manual') return t('Runs only when triggered manually via Run Now.');
    if (trigger.type === 'boot') return t('Runs automatically after the server boots (@reboot).');
    if (trigger.type === 'one_time') return trigger.runAt ? t('Runs once at {time}.', { time: new Date(trigger.runAt).toLocaleString() }) : t('Choose a date and time.');
    if (!validCron) return t('Invalid cron expression.');
    try {
      return describeCron(expr);
    } catch {
      return expr;
    }
  }, [trigger, expr, validCron]);

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-[0.8rem] overflow-y-auto p-[0.85rem] lg:grid-cols-2">
      {/* Left column: trigger builder */}
      <div className="space-y-[0.75rem] rounded-[0.5rem] border border-line bg-panel-2/60 p-[0.8rem]">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-[0.4rem] text-[0.8rem] font-semibold text-white">
            <CalendarClock className="h-[0.95rem] w-[0.95rem] text-purple" /> {t('Trigger & Schedule')}
          </h3>
          {trigger.type !== 'manual' && (
            <div className="flex items-center gap-[0.4rem]">
              <Toggle
                checked={trigger.enabled}
                disabled={disabled}
                onChange={(enabled) => onTriggerChange({ ...trigger, enabled })}
                label={t('Schedule active')}
              />
              <span className="text-[0.72rem] text-ink-2">{trigger.enabled ? t('Active') : t('Paused')}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-[0.35rem]">
          {triggerTypes.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={disabled}
              onClick={() =>
                onTriggerChange({
                  ...trigger,
                  type: opt.id,
                  expression: opt.id === 'cron' ? trigger.expression || '0 2 * * *' : null,
                  runAt: opt.id === 'one_time' ? trigger.runAt || new Date(Date.now() + 3_600_000).toISOString() : null,
                  enabled: opt.id === 'manual' ? false : trigger.enabled,
                })
              }
              className={`rounded-[0.38rem] border px-[0.65rem] py-[0.34rem] text-[0.72rem] font-medium transition-colors ${
                trigger.type === opt.id
                  ? 'border-purple bg-purple/20 text-white'
                  : 'border-line-strong bg-field text-muted hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {trigger.type === 'cron' && (
          <div className="space-y-[0.65rem] border-t border-line-soft pt-[0.65rem]">
            <VisualScheduleEditor
              expr={expr}
              disabled={disabled}
              onChange={(nextExpr) => onTriggerChange({ ...trigger, expression: nextExpr })}
            />

            <div className="grid grid-cols-1 gap-[0.5rem] pt-[0.35rem] sm:grid-cols-2">
              <label className="space-y-[0.25rem]">
                <span className="text-[0.7rem] text-muted">{t('Cron expression (5 fields)')}</span>
                <input
                  type="text"
                  disabled={disabled}
                  value={expr}
                  onChange={(e) => onTriggerChange({ ...trigger, expression: e.target.value })}
                  className={`${INPUT} w-full font-mono`}
                />
              </label>
              <label className="space-y-[0.25rem]">
                <span className="text-[0.7rem] text-muted">{t('Preset')}</span>
                <select
                  disabled={disabled}
                  value=""
                  onChange={(e) => {
                    if (e.target.value) onTriggerChange({ ...trigger, expression: e.target.value });
                  }}
                  className={`${INPUT} w-full`}
                >
                  <option value="">{t('Choose a preset...')}</option>
                  {CRON_PRESETS.map((p) => (
                    <option key={p.expr} value={p.expr}>
                      {p.label} ({p.expr})
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {!validCron && <p className="text-[0.72rem] text-red">{t('Enter a valid 5-field cron expression or macro.')}</p>}
          </div>
        )}

        {trigger.type === 'one_time' && (
          <div className="space-y-[0.4rem] border-t border-line-soft pt-[0.65rem]">
            <label className="block space-y-[0.25rem]">
              <input type="checkbox" checked={lowTraffic} disabled={disabled} onChange={e => onLowTrafficChange(e.target.checked)} />
              {' '}{t('Wait for quiet traffic when resource management is enabled')}
            </label>
            <label className="block space-y-[0.25rem]">
              <span className="text-[0.7rem] text-muted">{t('Run date & time')}</span>
              <input
                type="datetime-local"
                disabled={disabled}
                value={trigger.runAt ? new Date(Date.parse(trigger.runAt) - new Date(trigger.runAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}
                onChange={(e) => {
                  const v = e.target.value ? new Date(e.target.value).toISOString() : null;
                  onTriggerChange({ ...trigger, runAt: v });
                }}
                className={`${INPUT} w-full [color-scheme:dark]`}
              />
            </label>
          </div>
        )}

        <div className="grid grid-cols-1 gap-[0.55rem] border-t border-line-soft pt-[0.65rem] sm:grid-cols-2">
          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Timezone')}</span>
            <input
              type="text"
              disabled={disabled}
              placeholder={capabilities?.timeZone ?? 'UTC'}
              value={trigger.timezone ?? ''}
              onChange={(e) => onTriggerChange({ ...trigger, timezone: e.target.value.trim() || null })}
              className={`${INPUT} w-full`}
            />
          </label>
          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Missed execution policy')}</span>
            <select
              disabled={disabled}
              value={trigger.catchUpPolicy}
              onChange={(e) => onTriggerChange({ ...trigger, catchUpPolicy: e.target.value as AutomationCatchUpPolicy })}
              className={`${INPUT} w-full`}
            >
              <option value="skip">{t('Skip missed executions (Recommended)')}</option>
              <option value="run_once">{t('Run once after recovery')}</option>
              <option value="catch_up">{t('Catch up with bound')}</option>
            </select>
          </label>
          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Overlap policy')}</span>
            <select
              disabled={disabled}
              value={policy.overlapPolicy}
              onChange={(e) => onPolicyChange({ ...policy, overlapPolicy: e.target.value as AutomationOverlapPolicy })}
              className={`${INPUT} w-full`}
            >
              <option value="skip">{t('Skip new run if active (Recommended)')}</option>
              <option value="queue">{t('Queue pending run')}</option>
              <option value="replace">{t('Replace running execution')}</option>
              <option value="parallel">{t('Allow parallel runs')}</option>
            </select>
          </label>
          {policy.overlapPolicy === 'parallel' && (
            <label className="space-y-[0.25rem]">
              <span className="text-[0.7rem] text-muted">{t('Max parallel runs')}</span>
              <input
                type="number"
                min={1}
                max={16}
                disabled={disabled}
                value={policy.maxParallel}
                onChange={(e) => onPolicyChange({ ...policy, maxParallel: Math.min(16, Math.max(1, Number(e.target.value) || 1)) })}
                className={`${INPUT} w-full`}
              />
            </label>
          )}
        </div>
      </div>

      {/* Right column: interpretation & upcoming runs */}
      <div className="space-y-[0.7rem] rounded-[0.5rem] border border-line bg-panel-2/60 p-[0.8rem]">
        <h3 className="flex items-center gap-[0.4rem] text-[0.8rem] font-semibold text-white">
          <Clock className="h-[0.95rem] w-[0.95rem] text-brand-2" /> {t('Schedule Preview')}
        </h3>
        <div className="rounded-[0.42rem] border border-line-soft bg-panel p-[0.65rem] text-[0.76rem] text-ink">
          <p className="font-medium text-white">{description}</p>
          <p className="mt-[0.25rem] text-[0.7rem] text-muted">
            {t('Host timezone: {tz} · Scheduler: {daemon}', {
              tz: trigger.timezone || capabilities?.timeZone || 'UTC',
              daemon: capabilities?.cronDaemon ?? t('not detected'),
            })}
          </p>
        </div>

        <div>
          <h4 className="mb-[0.35rem] text-[0.72rem] font-medium text-muted">{t('Upcoming runs')}</h4>
          {nextRuns.length === 0 ? (
            <p className="text-[0.72rem] text-subtle">{t('No upcoming scheduled executions.')}</p>
          ) : (
            <ul className="space-y-[0.28rem] font-mono text-[0.72rem] text-ink-2">
              {nextRuns.map((ts, idx) => (
                <li key={idx} className="flex items-center gap-[0.45rem] rounded-[0.32rem] bg-panel/80 px-[0.55rem] py-[0.28rem]">
                  <span className="h-[0.4rem] w-[0.4rem] rounded-full bg-purple" />
                  <span>{ts}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-start gap-[0.4rem] rounded-[0.4rem] border border-line-soft bg-panel/70 p-[0.6rem] text-[0.68rem] text-muted">
          <Info className="mt-[0.08rem] h-[0.85rem] w-[0.85rem] shrink-0 text-brand-2" />
          <span>
            {t('Daylight-saving transitions follow the host cron daemon wall clock. Published cron triggers keep running on the Linux host even if the browser or Servix web/API service restarts.')}
          </span>
        </div>
      </div>
    </div>
  );
}
