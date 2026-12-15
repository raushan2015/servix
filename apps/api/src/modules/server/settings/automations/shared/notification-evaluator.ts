// Author: RAUSHAN KUMAR CHAUDHARY
import type { AutomationCompletionEvent, AutomationNotificationChannel } from '@servix/types';

export interface NotificationRuleState {
  enabled: boolean;
  onFailure: boolean;
  onTimeout: boolean;
  onSuccess: boolean;
  onRecovery: boolean;
  consecutiveFailures: number;
  cooldownMin: number;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  channels: AutomationNotificationChannel[];
  failureStreak: number;
  lastNotifiedAt: Date | null;
  lastStatus: string | null;
}

export interface NotificationEvaluation {
  shouldNotify: boolean;
  reason: 'failure' | 'timeout' | 'recovery' | 'success' | null;
  nextFailureStreak: number;
  suppressedBy: 'disabled' | 'threshold' | 'cooldown' | 'quiet_hours' | 'unmatched' | null;
}

function toMinutes(hhmm: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function isInQuietHours(now: Date, start: string | null, end: string | null): boolean {
  if (!start || !end) return false;
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === null || e === null || s === e) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  if (s < e) return cur >= s && cur < e;
  // Overnight window, e.g. 22:00 -> 07:00
  return cur >= s || cur < e;
}

/**
 * Pure notification rule evaluator for automation run completion events.
 * Tracks consecutive failure streaks, recovery transitions, cooldown windows,
 * and optional quiet hours without side effects.
 */
export function evaluateNotificationRule(
  rule: NotificationRuleState,
  event: Pick<AutomationCompletionEvent, 'status'>,
  now = new Date(),
): NotificationEvaluation {
  const isFailure = event.status === 'failed';
  const isTimeoutOrInterrupted = event.status === 'timed_out' || event.status === 'interrupted';
  const isBad = isFailure || isTimeoutOrInterrupted;
  const isSuccess = event.status === 'success';

  const prevStreak = Math.max(0, rule.failureStreak);
  const nextFailureStreak = isBad ? prevStreak + 1 : isSuccess ? 0 : prevStreak;

  if (!rule.enabled) {
    return { shouldNotify: false, reason: null, nextFailureStreak, suppressedBy: 'disabled' };
  }

  let reason: NotificationEvaluation['reason'] = null;
  if (isTimeoutOrInterrupted && (rule.onTimeout || rule.onFailure)) {
    if (nextFailureStreak < Math.max(1, rule.consecutiveFailures)) {
      return { shouldNotify: false, reason: null, nextFailureStreak, suppressedBy: 'threshold' };
    }
    reason = 'timeout';
  } else if (isFailure && rule.onFailure) {
    if (nextFailureStreak < Math.max(1, rule.consecutiveFailures)) {
      return { shouldNotify: false, reason: null, nextFailureStreak, suppressedBy: 'threshold' };
    }
    reason = 'failure';
  } else if (isSuccess && prevStreak >= Math.max(1, rule.consecutiveFailures) && rule.onRecovery) {
    reason = 'recovery';
  } else if (isSuccess && rule.onSuccess) {
    reason = 'success';
  } else {
    return { shouldNotify: false, reason: null, nextFailureStreak, suppressedBy: 'unmatched' };
  }

  // Cooldown suppresses duplicate alerts (recovery always breaks through cooldown)
  if (reason !== 'recovery' && rule.cooldownMin > 0 && rule.lastNotifiedAt) {
    const elapsedMs = now.getTime() - rule.lastNotifiedAt.getTime();
    if (elapsedMs < rule.cooldownMin * 60_000) {
      return { shouldNotify: false, reason: null, nextFailureStreak, suppressedBy: 'cooldown' };
    }
  }

  if (isInQuietHours(now, rule.quietHoursStart, rule.quietHoursEnd)) {
    return { shouldNotify: false, reason: null, nextFailureStreak, suppressedBy: 'quiet_hours' };
  }

  return { shouldNotify: true, reason, nextFailureStreak, suppressedBy: null };
}
