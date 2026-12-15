// Author: RAUSHAN KUMAR CHAUDHARY
'use client';
import type { UpsDeviceSummary } from '@servix/types';
import { t } from '@/lib/i18n';
export function DevicesTable({
  devices,
  selectedId,
  onSelect,
  onConfigure,
  onRemove,
  canManage,
}: {
  devices: UpsDeviceSummary[];
  selectedId: string;
  onSelect: (id: string) => void;
  onConfigure: (device: UpsDeviceSummary) => void;
  onRemove: (device: UpsDeviceSummary) => void;
  canManage: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface-1">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-line bg-surface-2 text-ink-3">
          <tr>
            {['Name', 'Model', 'Connection', 'Battery', 'Runtime', 'Load', 'Status', 'Actions'].map(
              (h) => (
                <th key={h} scope="col" className="px-3 py-3 font-medium">
                  {t(h)}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {devices.map((d) => (
            <tr key={d.id} className={selectedId === d.id ? 'bg-primary-500/10' : ''}>
              <td className="px-3 py-3">
                <button
                  type="button"
                  onClick={() => onSelect(d.id)}
                  aria-pressed={selectedId === d.id}
                  className="font-medium hover:underline"
                >
                  {d.name}
                </button>
              </td>
              <td className="px-3 py-3">
                {d.manufacturer} {d.model}
              </td>
              <td className="px-3 py-3">{d.connection}</td>
              <td className="px-3 py-3">
                {d.batteryPercent === null ? '—' : `${d.batteryPercent}%`}
              </td>
              <td className="px-3 py-3">
                {d.runtimeMinutes === null ? '—' : `${d.runtimeMinutes} min`}
              </td>
              <td className="px-3 py-3">{d.loadPercent === null ? '—' : `${d.loadPercent}%`}</td>
              <td
                className={`px-3 py-3 ${d.status === 'Online' ? 'text-emerald-400' : 'text-amber-400'}`}
                title={d.error}
              >
                {d.status}
              </td>
              <td className="px-3 py-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onSelect(d.id)}
                    className="rounded border border-line px-2 py-1"
                  >
                    {t('View')}
                  </button>
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => onConfigure(d)}
                        className="rounded border border-line px-2 py-1"
                      >
                        {t('Configure')}
                      </button>
                      {d.saved && (
                        <button
                          type="button"
                          onClick={() => onRemove(d)}
                          className="rounded border border-red/30 px-2 py-1 text-red"
                        >
                          {t('Remove')}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
