// Author: RAUSHAN KUMAR CHAUDHARY
import { Monitor, RefreshCcw } from 'lucide-react';
import type { DiagnosticsOverview } from '@servix/types';
import { Button } from '@servix/ui';
import { t } from '@/lib/i18n';

export function SystemInformation({ data, refreshing, onRefresh }: { data: DiagnosticsOverview['systemInfo']; refreshing: boolean; onRefresh: () => void }) {
  return (
    <div className="bg-canvas-1/50 border border-white/5 rounded-xl p-4 flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="bg-blue-600/20 p-1.5 rounded-md text-blue-500">
            <Monitor className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-medium">{t('System Information')}</h3>
        </div>
        <Button variant="outline" className="h-7 px-2 text-xs bg-white/5 border-white/5 hover:bg-white/10 text-white" onClick={onRefresh} disabled={refreshing}>
          <RefreshCcw className={`mr-1 h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} /> {t('Refresh')}
        </Button>
      </div>

      <div className="grid grid-cols-[100px_1fr] gap-y-2 text-sm">
        <div className="text-ink-3">{t('Hostname')}</div>
        <div className="font-medium">{data.hostname}</div>
        
        <div className="text-ink-3">{t('OS')}</div>
        <div className="font-medium">{data.os}</div>
        
        <div className="text-ink-3">{t('Kernel')}</div>
        <div className="font-medium">{data.kernel}</div>
        
        <div className="text-ink-3">{t('Uptime')}</div>
        <div className="font-medium">{data.uptime}</div>
        
        <div className="text-ink-3">{t('CPU')}</div>
        <div className="font-medium">{data.cpu}</div>
        
        <div className="text-ink-3">{t('Memory')}</div>
        <div className="font-medium">{data.memory}</div>
        
        <div className="text-ink-3">{t('Load Average')}</div>
        <div className="font-medium">{data.loadAverage}</div>
        
        <div className="text-ink-3">{t('Root Filesystem')}</div>
        <div className="font-medium">{data.rootFilesystem}</div>
        
        <div className="text-ink-3">{t('Docker Version')}</div>
        <div className="font-medium">{data.dockerVersion}</div>
        
        <div className="text-ink-3">{t('Virtualization')}</div>
        <div className="font-medium">{data.virtualization}</div>
        
        <div className="text-ink-3">{t('RAID')}</div>
        <div className="font-medium">{data.raid}</div>
      </div>
    </div>
  );
}
