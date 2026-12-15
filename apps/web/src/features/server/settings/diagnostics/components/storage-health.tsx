// Author: RAUSHAN KUMAR CHAUDHARY
import { Database } from 'lucide-react';
import type { DiagnosticsOverview } from '@servix/types';
import Link from 'next/link';
import { t } from '@/lib/i18n';

export function StorageHealth({ data }: { data: DiagnosticsOverview['storageHealth'] }) {
  return (
    <div className="bg-canvas-1/50 border border-white/5 rounded-xl p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-4">
        <div className="bg-blue-600/20 p-1.5 rounded-md text-blue-500">
          <Database className="w-4 h-4" />
        </div>
        <h3 className="text-sm font-medium">{t('Storage Health')}</h3>
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/5 mb-3">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-black/20 text-ink-3 text-xs border-b border-white/5">
            <tr>
              <th className="font-medium px-4 py-2">{t('Device')}</th>
              <th className="font-medium px-4 py-2">{t('Type')}</th>
              <th className="font-medium px-4 py-2">{t('Status')}</th>
              <th className="font-medium px-4 py-2">{t('Temp')}</th>
              <th className="font-medium px-4 py-2">{t('Health')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {data.map((disk) => (
              <tr key={disk.device} className="hover:bg-white/5 transition-colors">
                <td className="px-4 py-2 font-mono text-xs">{disk.device}</td>
                <td className="px-4 py-2 text-ink-2">{disk.type}</td>
                <td className="px-4 py-2">
                  <div className={`flex items-center gap-1.5 ${disk.health === 'Critical' ? 'text-red-500' : 'text-emerald-500'}`}>
                    <div className={`h-1.5 w-1.5 rounded-full ${disk.health === 'Critical' ? 'bg-red-500' : 'bg-emerald-500'}`} />
                    {disk.status}
                  </div>
                </td>
                <td className="px-4 py-2 text-ink-2">{disk.temp}</td>
                <td className="px-4 py-2">
                  <span className={`rounded border px-2 py-0.5 text-xs font-medium ${disk.health === 'Good' ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500' : disk.health === 'Unknown' ? 'border-line bg-panel-2 text-ink-2' : disk.health === 'Critical' ? 'border-red-500/20 bg-red-500/10 text-red-500' : 'border-amber-500/20 bg-amber-500/10 text-amber-500'}`}>
                    {disk.health}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      
      <Link href="/server/storage" className="flex h-8 w-full items-center justify-center rounded-[0.45rem] border border-white/5 bg-white/5 text-xs font-medium text-white hover:bg-white/10">
        {t('View SMART Data')}
      </Link>
    </div>
  );
}
