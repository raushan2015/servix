// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationExportBundle, AutomationSummary } from '@servix/types';
import { Download, Info } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { downloadText } from '@/features/server/settings/settings-format';
import { useServerApi } from '@/lib/use-server-api';
import { t } from '@/lib/i18n';

export function ExportAutomationDialog({
  automations,
  onClose,
}: {
  automations: AutomationSummary[];
  onClose: () => void;
}) {
  const { api } = useServerApi();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(automations.map((a) => a.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const doExport = async () => {
    setBusy(true);
    setError(null);
    try {
      const ids = [...selected].join(',');
      const bundle = await api<AutomationExportBundle>(`/server/automations/export${ids ? `?ids=${encodeURIComponent(ids)}` : ''}`);
      downloadText(
        `servix-automations-${new Date().toISOString().slice(0, 10)}.json`,
        `${JSON.stringify(bundle, null, 2)}\n`,
        'application/json',
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Export failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t('Export Automations')}
      subtitle={t('Download selected automation scripts and non-secret metadata as JSON.')}
      width="34rem"
      onClose={onClose}
      footer={
        <div className="flex items-center justify-end gap-[0.5rem]">
          <Btn variant="outline" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn
            variant="primary"
            disabled={busy || selected.size === 0}
            icon={<Download className="h-[0.8rem] w-[0.8rem]" />}
            onClick={() => void doExport()}
          >
            {busy ? t('Exporting...') : t('Export ({count})', { count: selected.size })}
          </Btn>
        </div>
      }
    >
      <div className="space-y-[0.65rem] text-[0.76rem]">
        <div className="flex items-start gap-[0.45rem] rounded-[0.42rem] border border-line-strong bg-panel-2 p-[0.6rem] text-[0.72rem] text-muted">
          <Info className="mt-[0.1rem] h-[0.9rem] w-[0.9rem] shrink-0 text-brand-2" />
          <span>
            {t('Secret bindings and secret values are never included in exports. Use Settings › Database & Backup for full server backups.')}
          </span>
        </div>

        <div className="max-h-[16rem] space-y-[0.28rem] overflow-y-auto rounded-[0.4rem] border border-line bg-field p-[0.45rem]">
          {automations.map((a) => (
            <label
              key={a.id}
              className="flex cursor-pointer items-center justify-between gap-[0.5rem] rounded-[0.32rem] px-[0.45rem] py-[0.32rem] hover:bg-panel-2"
            >
              <span className="flex items-center gap-[0.45rem] text-white">
                <input
                  type="checkbox"
                  checked={selected.has(a.id)}
                  onChange={() => toggle(a.id)}
                  className="accent-purple"
                />
                {a.name}
              </span>
              <span className="font-mono text-[0.68rem] text-muted">{a.language}</span>
            </label>
          ))}
        </div>

        {error && <p className="text-[0.72rem] text-red">{error}</p>}
      </div>
    </Dialog>
  );
}
