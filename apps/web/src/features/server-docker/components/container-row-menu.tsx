// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ContainerItem } from '@servix/types';
import { MoreVertical } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { t, tk } from '@/lib/i18n';
import { useIsClient } from '@/lib/use-is-client';
import { webUiUrl } from '../docker-format';

export type RowAction = 'update' | 'restart' | 'pause' | 'unpause' | 'kill' | 'logs' | 'terminal' | 'files' | 'inspect' | 'edit' | 'remove';

export function ContainerRowMenu({ c, onAction, className = 'flex h-[1.7rem] w-[1.7rem] items-center justify-center rounded-[0.3rem] border border-line-strong text-ink hover:border-brand/60' }: { c: ContainerItem; onAction: (a: RowAction) => void; className?: string }) {
  const running = c.state === 'running';
  const webUi = useIsClient() && running ? webUiUrl(c, window.location.hostname) : null;
  const items: [RowAction, string, boolean][] = [
    ['update', tk('Update to the newest image'), c.update === 'available'],
    ['restart', tk('Restart'), running],
    ['pause', tk('Pause'), running],
    ['unpause', tk('Resume'), c.state === 'paused'],
    ['kill', tk('Kill'), running],
    ['logs', tk('View logs'), true],
    ['terminal', tk('Run command'), running],
    ['files', tk('Browse files'), running],
    ['inspect', tk('Inspect'), true],
    ['edit', tk('Edit…'), true],
    ['remove', tk('Remove…'), true],
  ];
  return (
    <MenuButton label={t('More actions for {name}', { name: c.name })} trigger={<MoreVertical className="h-[0.9rem] w-[0.9rem]" />} className={className} menuClassName="w-[12rem]">
      {(close) => [
        webUi && (
          <a key="webui" role="menuitem" href={webUi} target="_blank" rel="noreferrer" onClick={close} className={menuItem}>
            {t('Open WebUI')}
          </a>
        ),
        ...items
          .filter(([, , show]) => show)
          .map(([a, label]) => (
            <button
              key={a}
              role="menuitem"
              type="button"
              onClick={() => {
                close();
                onAction(a);
              }}
              className={`${menuItem} ${a === 'remove' || a === 'kill' ? 'text-red' : a === 'update' ? 'text-brand-2' : ''}`}
            >
              {t(label)}
            </button>
          )),
      ]}
    </MenuButton>
  );
}
