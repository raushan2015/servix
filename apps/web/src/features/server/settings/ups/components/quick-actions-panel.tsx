// Author: RAUSHAN KUMAR CHAUDHARY
'use client';
import type { UpsDeviceDetail, UpsQuickActionPayload } from '@servix/types';
import { t } from '@/lib/i18n';
export function QuickActionsPanel({
  device,
  onAction,
  isPending,
  canOperate,
}: {
  device: UpsDeviceDetail;
  onAction: (action: UpsQuickActionPayload) => void;
  isPending: boolean;
  canOperate: boolean;
}) {
  const commands = device.commands.filter((c) => /^(test\.|calibrate\.|beeper\.|outlet\.)/.test(c));
  return (
    <div className="space-y-3 rounded-lg border border-line bg-surface-1 p-4">
      <h3 className="text-sm font-medium text-ink">{t('Device Commands')}</h3>
      <p className="text-xs text-ink-3">
        {t(
          'Commands reported by this UPS. Calibration discharges the battery; outlet commands may interrupt power.',
        )}
      </p>
      {!commands.length && (
        <p className="text-sm text-ink-3">{t('No supported commands are available.')}</p>
      )}
      {(!device.config.username || !device.config.hasPassword) && (
        <p className="text-xs text-amber-400">
          {t('Configure NUT command credentials to enable controls.')}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {commands.map((command) => (
          <button
            key={command}
            type="button"
            disabled={
              isPending ||
              !canOperate ||
              device.status === 'Offline' ||
              !device.config.username ||
              !device.config.hasPassword
            }
            onClick={() => onAction({ action: 'command', deviceId: device.id, command })}
            className="rounded border border-line bg-surface-2 px-3 py-2 text-xs disabled:opacity-40"
          >
            {command}
          </button>
        ))}
      </div>
    </div>
  );
}
