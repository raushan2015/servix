// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Box, Folder, HardDrive, Layers, Server } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { FolderPickerDialog } from '@/components/pickers/folder-picker-dialog';
import { useContainers, useStacks } from '@/features/server-docker/api/queries';
import { useStorageOverview } from '@/features/server-storage/api/queries';
import { useServices } from '@/features/server/settings/services/api/queries';
import { Btn } from '@/features/server/settings/components/btn';
import { t } from '@/lib/i18n';

type ResourceKind = 'folder' | 'container' | 'stack' | 'service' | 'mount';

export function HostResourcePickerDialog({
  onInsertVariable,
  onClose,
}: {
  onInsertVariable: (key: string, value: string) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<ResourceKind>('container');
  const [varName, setVarName] = useState('TARGET_CONTAINER');
  const [selectedValue, setSelectedValue] = useState('');
  const [browseFolder, setBrowseFolder] = useState(false);

  const containers = useContainers().data ?? [];
  const stacks = useStacks().data ?? [];
  const services = useServices().data?.services ?? [];
  const storage = useStorageOverview().data;
  const mounts = (storage?.drives ?? []).flatMap((d) =>
    d.partitions.filter((p) => p.mountPoint).map((p) => ({ label: `${p.mountPoint} (${p.path})`, value: p.mountPoint! })),
  );

  const switchKind = (next: ResourceKind) => {
    setKind(next);
    setSelectedValue('');
    const defaults: Record<ResourceKind, string> = {
      folder: 'TARGET_DIR',
      container: 'TARGET_CONTAINER',
      stack: 'TARGET_STACK',
      service: 'TARGET_SERVICE',
      mount: 'TARGET_MOUNT',
    };
    setVarName(defaults[next]);
  };

  if (browseFolder) {
    return (
      <FolderPickerDialog
        initial={selectedValue || '/'}
        subtitle={t('Select a host directory to bind as an environment variable.')}
        onClose={() => setBrowseFolder(false)}
        onPick={(p) => {
          setSelectedValue(p);
          setBrowseFolder(false);
        }}
      />
    );
  }

  const tabs: { id: ResourceKind; label: string; icon: typeof Box }[] = [
    { id: 'container', label: t('Containers'), icon: Box },
    { id: 'stack', label: t('Stacks'), icon: Layers },
    { id: 'service', label: t('Services'), icon: Server },
    { id: 'mount', label: t('Storage'), icon: HardDrive },
    { id: 'folder', label: t('Folder'), icon: Folder },
  ];

  const validKey = /^[A-Z_][A-Z0-9_]{0,63}$/.test(varName.trim().toUpperCase());

  return (
    <Dialog
      title={t('Insert Host Resource Variable')}
      subtitle={t('Pick a validated host folder, container, stack, service or storage mount and bind it as an environment variable.')}
      width="36rem"
      onClose={onClose}
      footer={
        <div className="flex items-center justify-end gap-[0.5rem]">
          <Btn variant="outline" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn
            variant="primary"
            disabled={!validKey || !selectedValue.trim()}
            onClick={() => {
              onInsertVariable(varName.trim().toUpperCase(), selectedValue.trim());
              onClose();
            }}
          >
            {t('Bind as Variable')}
          </Btn>
        </div>
      }
    >
      <div className="space-y-[0.7rem] text-[0.76rem]">
        <div className="flex flex-wrap gap-[0.3rem]">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchKind(tab.id)}
                className={`inline-flex items-center gap-[0.35rem] rounded-[0.35rem] border px-[0.6rem] py-[0.3rem] text-[0.72rem] ${
                  kind === tab.id ? 'border-purple bg-purple/20 text-white' : 'border-line-strong bg-field text-muted hover:text-white'
                }`}
              >
                <Icon className="h-[0.8rem] w-[0.8rem]" /> {tab.label}
              </button>
            );
          })}
        </div>

        <label className="block space-y-[0.25rem]">
          <span className="text-[0.7rem] text-muted">{t('Environment variable name')}</span>
          <input
            type="text"
            value={varName}
            onChange={(e) => setVarName(e.target.value.toUpperCase())}
            className="h-[2rem] w-full rounded-[0.38rem] border border-line-strong bg-field px-[0.55rem] font-mono text-white"
          />
        </label>

        {kind === 'folder' ? (
          <div className="flex gap-[0.45rem]">
            <input
              type="text"
              value={selectedValue}
              onChange={(e) => setSelectedValue(e.target.value)}
              placeholder="/var/lib/servix"
              className="h-[2rem] flex-1 rounded-[0.38rem] border border-line-strong bg-field px-[0.55rem] font-mono text-white"
            />
            <Btn variant="outline" size="sm" onClick={() => setBrowseFolder(true)}>
              {t('Browse...')}
            </Btn>
          </div>
        ) : (
          <div className="max-h-[14rem] space-y-[0.25rem] overflow-y-auto rounded-[0.4rem] border border-line bg-field p-[0.4rem]">
            {kind === 'container' &&
              (containers.length === 0 ? (
                <p className="p-[0.75rem] text-center text-muted">{t('No Docker containers found.')}</p>
              ) : (
                containers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedValue(c.name)}
                    className={`flex w-full items-center justify-between rounded-[0.32rem] px-[0.55rem] py-[0.36rem] text-left ${
                      selectedValue === c.name ? 'bg-purple/20 text-white' : 'text-ink-2 hover:bg-panel-2'
                    }`}
                  >
                    <span className="font-mono">{c.name}</span>
                    <span className="text-[0.68rem] text-muted">{c.state}</span>
                  </button>
                ))
              ))}

            {kind === 'stack' &&
              (stacks.length === 0 ? (
                <p className="p-[0.75rem] text-center text-muted">{t('No Docker stacks found.')}</p>
              ) : (
                stacks.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setSelectedValue(s.name)}
                    className={`flex w-full items-center justify-between rounded-[0.32rem] px-[0.55rem] py-[0.36rem] text-left ${
                      selectedValue === s.name ? 'bg-purple/20 text-white' : 'text-ink-2 hover:bg-panel-2'
                    }`}
                  >
                    <span className="font-mono">{s.name}</span>
                    <span className="text-[0.68rem] text-muted">
                      {s.running}/{s.services}
                    </span>
                  </button>
                ))
              ))}

            {kind === 'service' &&
              (services.length === 0 ? (
                <p className="p-[0.75rem] text-center text-muted">{t('No Linux services found.')}</p>
              ) : (
                services.slice(0, 80).map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setSelectedValue(s.name)}
                    className={`flex w-full items-center justify-between rounded-[0.32rem] px-[0.55rem] py-[0.36rem] text-left ${
                      selectedValue === s.name ? 'bg-purple/20 text-white' : 'text-ink-2 hover:bg-panel-2'
                    }`}
                  >
                    <span className="font-mono">{s.name}</span>
                    <span className="text-[0.68rem] text-muted">{s.state}</span>
                  </button>
                ))
              ))}

            {kind === 'mount' &&
              (mounts.length === 0 ? (
                <p className="p-[0.75rem] text-center text-muted">{t('No mounted storage volumes found.')}</p>
              ) : (
                mounts.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setSelectedValue(m.value)}
                    className={`flex w-full items-center justify-between rounded-[0.32rem] px-[0.55rem] py-[0.36rem] text-left ${
                      selectedValue === m.value ? 'bg-purple/20 text-white' : 'text-ink-2 hover:bg-panel-2'
                    }`}
                  >
                    <span className="font-mono">{m.label}</span>
                  </button>
                ))
              ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
