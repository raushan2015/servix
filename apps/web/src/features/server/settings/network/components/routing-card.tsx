// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetRoute } from '@servix/types';
import { Plus } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { RouteRowMenu } from './route-row-menu';
import { t } from '@/lib/i18n';

const dest = (r: NetRoute) => (r.destination === 'default' ? (r.family === 4 ? '0.0.0.0/0' : '::/0') : r.destination);

/** Routing Table: the main table, IPv4 then IPv6. */
export function RoutingCard({ routes, canManage, onAdd, onDelete, onCopy }: { routes: NetRoute[]; canManage: boolean; onAdd: () => void; onDelete: (r: NetRoute) => void; onCopy: (r: NetRoute) => void }) {
  return (
    <Panel title={t('Routing Table')} tight actions={<Btn aria-label={t('Add route')} disabled={!canManage} onClick={onAdd} className="w-[2rem] px-0" icon={<Plus className="h-[0.9rem] w-[0.9rem]" />} />}>
      <div className="mx-[0.45rem] mt-[0.45rem] mb-[0.5rem] min-h-0 flex-1 overflow-y-auto rounded-[0.35rem] border border-line">
        <table className="w-full table-fixed text-left text-[0.74rem]">
          <colgroup>
            <col className="w-[5.9rem]" />
            <col className="w-[5.2rem]" />
            <col className="w-[4.6rem]" />
            <col className="w-[3.2rem]" />
            <col />
          </colgroup>
          <thead className="sticky top-0 z-[1] bg-[#0a1e3d] text-ink-2">
            <tr className="h-[1.85rem]">
              <th className="pl-[0.6rem] font-normal">{t('Destination')}</th>
              <th className="font-normal">{t('Gateway')}</th>
              <th className="font-normal">{t('Interface')}</th>
              <th className="font-normal">{t('Metric')}</th>
              <th className="pr-[0.6rem] text-right font-normal">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {routes.map((r) => (
              <tr key={`${r.family}-${r.destination}-${r.dev}-${r.gateway}-${r.metric}`} className="h-[1.95rem] border-t border-line text-ink">
                <td className="truncate pl-[0.6rem] text-white" title={`${dest(r)}${r.protocol ? ` · ${r.protocol}` : ''}${r.saved ? ' · saved' : ''}`}>
                  {dest(r)}
                </td>
                <td className="truncate" title={r.gateway ?? undefined}>
                  {r.gateway ?? (r.family === 4 ? '0.0.0.0' : '::')}
                </td>
                <td className="truncate">{r.dev ?? '-'}</td>
                <td>{r.metric ?? 0}</td>
                <td className="pr-[0.6rem] text-right">
                  <RouteRowMenu r={r} canManage={canManage} onDelete={() => onDelete(r)} onCopy={() => onCopy(r)} />
                </td>
              </tr>
            ))}
            {!routes.length && (
              <tr>
                <td colSpan={5} className="py-[1rem] text-center text-muted">
                  {t('No routes')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
