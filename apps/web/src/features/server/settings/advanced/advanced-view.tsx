// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { KernelParamGroup } from '@servix/types';
import { Cpu, Database, HardDrive, Network, Plus, RotateCcw, SlidersHorizontal, Trash2, Upload, Download, Wrench } from 'lucide-react';
import { useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { SelectInput } from '@/components/form/fields';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useMe } from '@/features/profile/api/queries';
import { useServerApi } from '@/lib/use-server-api';
import { Btn } from '../components/btn';
import { FeedbackBar } from '../components/feedback-bar';
import { Panel } from '../components/panel';
import { SettingsHeader } from '../components/settings-header';
import { SettingsNav } from '../components/settings-nav';
import { bytes, downloadText } from '../settings-format';
import { useFeedback } from '../use-feedback';
import { useDropCaches } from './api/actions/use-drop-caches';
import { useForgetKernelParam } from './api/actions/use-forget-kernel-param';
import { useResetKernelParams } from './api/actions/use-reset-kernel-params';
import { useSetKernelParams } from './api/actions/use-set-kernel-params';
import { useSetThp } from './api/actions/use-set-thp';
import { useAdvancedOverview } from './api/queries';
import { CustomConfiguration } from './components/custom-configuration';
import { CustomParamDialog } from './components/custom-param-dialog';
import { KernelParamsCard } from './components/kernel-params-card';
import { t as tr } from '@/lib/i18n';

const GROUPS: { group: KernelParamGroup; subtitle: string; icon: typeof Cpu }[] = [
  { group: 'Memory', get subtitle() { return tr('Swap, caches and overcommit.'); }, icon: Database },
  { group: 'Network', get subtitle() { return tr('Forwarding, TCP behaviour and protection.'); }, icon: Network },
  { group: 'File System', get subtitle() { return tr('Open files and file watches.'); }, icon: HardDrive },
  { group: 'Kernel', get subtitle() { return tr('Panic behaviour, process ids and logs.'); }, icon: Cpu },
  { group: 'Custom', get subtitle() { return tr('Parameters you added.'); }, icon: SlidersHorizontal },
];

/** My Server › Settings › Advanced: the host's kernel parameters (sysctl), read live and written for real. */
export function AdvancedSettingsView() {
  const { activeId, can } = useServerApi();
  const { data, dataUpdatedAt, isFetching, refetch } = useAdvancedOverview();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('system:config');
  const fb = useFeedback();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [dialog, setDialog] = useState<'custom' | 'reset' | 'drop' | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const setParams = useSetKernelParams();
  const forget = useForgetKernelParam();
  const reset = useResetKernelParams();
  const thp = useSetThp();
  const drop = useDropCaches();

  const params = data?.params ?? [];
  const changes = Object.fromEntries(Object.entries(draft).filter(([k, v]) => v.trim() !== '' && v !== params.find((p) => p.key === k)?.value));
  const count = Object.keys(changes).length;
  const persisted = Object.fromEntries(params.filter((p) => p.persisted != null).map((p) => [p.key, p.persisted!]));

  const apply = (c: Record<string, string>, done: string) => fb.run(setParams.mutateAsync({ changes: c }), done);

  return (
    <section key={activeId} className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SettingsHeader
        icon={SlidersHorizontal}
        crumb={tr('Advanced')}
        title={tr('Advanced')}
        subtitle={tr('Kernel parameters and memory behaviour of this server. Changes apply immediately and are kept across reboots — change them only if you understand their impact.')}
        updatedAt={dataUpdatedAt || undefined}
        refreshing={isFetching}
        onRefresh={() => void refetch()}
      />

      <div className="mt-[0.9rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[12.35rem_minmax(0,1fr)] lg:grid-rows-[1fr] gap-x-[0.8rem]">
        <div className="flex min-h-0 flex-col">
          <SettingsNav />
        </div>

        <div className="flex min-h-0 flex-col gap-[0.7rem] overflow-y-auto pr-2 pb-4">
          <div className="flex items-center gap-[0.6rem]">
            <p className="min-w-0 flex-1 truncate text-[0.78rem] text-ink-2">
              {data ? tr('{length} value{v2} kept across reboots in {configPath}', { length: Object.keys(persisted).length, v2: Object.keys(persisted).length === 1 ? '' : 's', configPath: data.configPath }) : tr('Reading the kernel…')}
            </p>
            {count > 0 && (
              <Btn onClick={() => setDraft({})} disabled={setParams.isPending}>
                {tr('Discard')}
              </Btn>
            )}
            <Btn icon={<Plus className="h-[0.85rem] w-[0.85rem]" />} disabled={!canManage} onClick={() => setDialog('custom')}>
              {tr('Add Parameter')}
            </Btn>
            <Btn variant="primary" disabled={!canManage || !count || setParams.isPending} onClick={() => void apply(changes, `Applied ${count} kernel parameter${count === 1 ? '' : 's'}.`).then((ok) => ok && setDraft({}))}>
              {setParams.isPending ? tr('Applying…') : tr('Apply Changes{v1}', { v1: count ? ` (${count})` : '' })}
            </Btn>
          </div>
          <FeedbackBar error={fb.error} notice={fb.notice} onDismiss={fb.dismiss} />

          {!data ? (
            <div className="p-8 text-center text-ink-2">{tr('Loading…')}</div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-[0.8rem] xl:grid-cols-2">
              {GROUPS.map((g) => (
                <KernelParamsCard
                  key={g.group}
                  title={g.group}
                  subtitle={g.subtitle}
                  icon={g.icon}
                  params={params.filter((p) => p.group === g.group)}
                  draft={draft}
                  canManage={canManage}
                  onChange={(key, value) => setDraft((d) => ({ ...d, [key]: value }))}
                  onForget={(key) => void fb.run(forget.mutateAsync({ key }), `${key} is no longer persisted; the running value stays until the next reboot.`)}
                />
              ))}

              <Panel title={tr('Memory Maintenance')} subtitle={tr('Huge pages and the page cache.')} icon={Wrench} tight>
                <div className="flex flex-col gap-[0.7rem] px-[0.8rem] py-[0.6rem]">
                  <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_11rem] items-center gap-[0.8rem]">
                    <div>
                      <p className="text-[0.8rem] font-medium text-white">{tr('Transparent Huge Pages')}</p>
                      <p className="text-[0.68rem] text-ink-2">{data.thp ? tr('Applies until the next reboot (databases often want madvise or never)') : tr('Not available on this kernel')}</p>
                    </div>
                    {data.thp && (
                      <SelectInput value={data.thp.value} disabled={!canManage || thp.isPending} onChange={(e) => void fb.run(thp.mutateAsync({ mode: e.target.value }), `Transparent huge pages set to ${e.target.value}.`)} className="!h-[1.9rem] text-[0.78rem]">
                        {data.thp.options.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </SelectInput>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-[1rem]">
                    <div>
                      <p className="text-[0.8rem] font-medium text-white">{tr('Page Cache')}</p>
                      <p className="text-[0.68rem] text-ink-2">{data.memory ? tr('{v1} of {v2} holds cached files · swap {v3} of {v4}', { v1: bytes(data.memory.cachedBytes), v2: bytes(data.memory.totalBytes), v3: bytes(data.memory.swapUsedBytes), v4: bytes(data.memory.swapTotalBytes) }) : '—'}</p>
                    </div>
                    <Btn icon={<Trash2 className="h-[0.85rem] w-[0.85rem]" />} disabled={!canManage || drop.isPending} onClick={() => setDialog('drop')}>
                      {drop.isPending ? tr('Dropping…') : tr('Drop Caches')}
                    </Btn>
                  </div>
                </div>
              </Panel>

              <Panel title={tr('Import, Export & Reset')} subtitle={tr('The values Servix keeps across reboots.')} icon={RotateCcw} tight>
                <div className="flex flex-wrap items-center gap-[0.5rem] px-[0.8rem] py-[0.7rem]">
                  <Btn icon={<Download className="h-[0.85rem] w-[0.85rem]" />} disabled={!Object.keys(persisted).length} onClick={() => downloadText(`kernel-parameters-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(persisted, null, 2), 'application/json')}>
                    {tr('Export')}
                  </Btn>
                  <Btn icon={<Upload className="h-[0.85rem] w-[0.85rem]" />} disabled={!canManage} onClick={() => picker.current?.click()}>
                    {tr('Import')}
                  </Btn>
                  <input
                    ref={picker}
                    type="file"
                    accept=".json,application/json"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      void f.text().then((t) => {
                        try {
                          const parsed = JSON.parse(t) as Record<string, unknown>;
                          const c = Object.fromEntries(Object.entries(parsed).filter(([, v]) => typeof v === 'string' || typeof v === 'number').map(([k, v]) => [k, String(v)]));
                          if (!Object.keys(c).length) throw new Error('empty');
                          void apply(c, `Imported ${Object.keys(c).length} kernel parameter(s).`);
                        } catch {
                          fb.setError(tr('That file is not an exported kernel-parameters JSON.'));
                        }
                      });
                    }}
                  />
                  <Btn variant="danger" icon={<RotateCcw className="h-[0.85rem] w-[0.85rem]" />} disabled={!canManage || !Object.keys(persisted).length} onClick={() => setDialog('reset')}>
                    {tr('Reset to Defaults')}
                  </Btn>
                </div>
              </Panel>

              <CustomConfiguration />
            </div>
          )}
        </div>
      </div>

      {dialog === 'custom' && <CustomParamDialog onClose={() => setDialog(null)} onSave={(key, value) => setParams.mutateAsync({ changes: { [key]: value } }).then(() => fb.setNotice(tr('{key} = {value} applied and persisted.', { key, value })))} />}
      {dialog === 'reset' && (
        <ConfirmDialog
          title={tr('Reset kernel parameters')}
          body={<>{tr('Remove {configPath} and reload this distribution’s own settings? {length} persisted value(s) are dropped.', { configPath: data?.configPath, length: Object.keys(persisted).length })}</>}
          confirm={tr('Reset')}
          onClose={() => setDialog(null)}
          onConfirm={() => reset.mutateAsync({}).then(() => (setDraft({}), fb.setNotice(tr('Kernel parameters reset to the distribution defaults.'))))}
        />
      )}
      {dialog === 'drop' && (
        <ConfirmDialog
          title={tr('Drop caches')}
          body={tr('Pending writes are flushed first, then cached file data is released. Nothing is lost, but disk reads are slower until the cache refills.')}
          confirm={tr('Drop Caches')}
          onClose={() => setDialog(null)}
          onConfirm={() => drop.mutateAsync({}).then((r) => fb.setNotice(tr('Caches dropped: {v1} released.', { v1: bytes(r.freedBytes) })))}
        />
      )}
    </section>
  );
}
