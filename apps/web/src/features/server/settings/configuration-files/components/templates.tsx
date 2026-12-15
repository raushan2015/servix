// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { LayoutTemplate, FileText, Copy } from 'lucide-react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../components/btn';
import { useServerApi } from '@/lib/use-server-api';
import { useFeedback } from '../../use-feedback';
import { t } from '@/lib/i18n';

/** Starting points for new config files under /etc — the text is applied to a real path. */
const TEMPLATES: { name: string; description: string; file: string; content: string }[] = [
  {
    name: 'Nginx (Reverse Proxy)',
    get description() { return t('Standard Nginx reverse proxy site'); },
    file: 'nginx-site.conf',
    content: `server {
    listen 80;
    server_name example.com;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
`,
  },
  {
    name: 'Docker Daemon',
    get description() { return t('Docker daemon.json template'); },
    file: 'daemon.json',
    content: `{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" },
  "storage-driver": "overlay2"
}
`,
  },
  {
    name: 'systemd drop-in',
    get description() { return t('Override unit settings (systemctl edit)'); },
    file: 'override.conf',
    content: `[Service]
# Restart the service whenever it exits
Restart=on-failure
RestartSec=5s
`,
  },
  {
    name: 'Environment',
    get description() { return t('Shell environment defaults'); },
    file: 'env.conf',
    content: `# System-wide environment (pam_env style)
EDITOR=nano
`,
  },
];

/** Template gallery: pick a template, choose a real /etc target path, save it. */
export function Templates({ onOpen }: { onOpen: (path: string) => void }) {
  const fb = useFeedback();
  const { api: serverApi } = useServerApi();
  const [selected, setSelected] = useState<(typeof TEMPLATES)[number] | null>(null);
  const [target, setTarget] = useState('');

  const apply = async () => {
    if (!selected) return;
    const path = target.trim().startsWith('/etc/') ? target.trim() : `/etc/servix/${selected.file}`;
    try {
      await serverApi('/server/config-files', {
        method: 'POST',
        body: JSON.stringify({ path, content: selected.content }),
        requiresStepUp: true,
        targetResource: path,
        remoteActionLabel: `Create config file ${path}`,
      });
      fb.setNotice(t('{path} created from template', { path }));
      setSelected(null);
      setTarget('');
      onOpen(path);
    } catch (e) {
      fb.setError((e as Error).message || t('Could not create the file'));
    }
  };

  return (
    <div className="bg-[#020a14] rounded-lg border border-line flex flex-col h-full min-h-0">
      {selected && (
        <Dialog
          title={t('New file from “{name}”', { name: selected.name })}
          subtitle={t('The template is written to a real path under /etc on this server.')}
          width="40rem"
          onClose={() => setSelected(null)}
          footer={
            <div className="flex justify-end gap-2">
              <Btn onClick={() => setSelected(null)}>{t('Cancel')}</Btn>
              <Btn variant="primary" onClick={() => void apply()}>
                {t('Create file')}
              </Btn>
            </div>
          }
        >
          <div className="flex flex-col gap-3">
            <label className="text-sm text-ink-2">
              {t('Target path (under /etc)')}
              <input
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder={`/etc/servix/${selected.file}`}
                className="mt-1 flex h-[2.1rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-2 font-mono text-xs text-white"
              />
            </label>
            <pre className="max-h-[18rem] overflow-auto rounded-[0.35rem] border border-line bg-black/30 p-2 font-mono text-[0.68rem] text-ink">{selected.content}</pre>
          </div>
        </Dialog>
      )}

      <div className="flex items-center justify-between p-3 border-b border-line">
        <div className="flex items-center gap-2 text-sm font-medium text-white">
          <LayoutTemplate className="w-4 h-4 text-brand" />
          {t('Templates')}
        </div>
        <span className="text-[0.68rem] text-ink-2">{t('Starting points — written to a path you choose')}</span>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-black/40 text-ink-3 sticky top-0">
            <tr>
              <th className="p-2 font-medium">{t('Name')}</th>
              <th className="p-2 font-medium">{t('Description')}</th>
              <th className="p-2 text-center font-medium">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-strong">
            {TEMPLATES.map((tpl) => (
              <tr key={tpl.name} className="group hover:bg-white/5">
                <td className="p-2">
                  <div className="flex items-center gap-2 text-white">
                    <FileText className="w-3.5 h-3.5 text-ink-3" />
                    <span className="truncate">{tpl.name}</span>
                  </div>
                </td>
                <td className="p-2 text-ink-3 truncate max-w-[200px]" title={tpl.description}>
                  {tpl.description}
                </td>
                <td className="p-2">
                  <div className="flex items-center justify-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                    <button className="p-1 text-ink-3 hover:text-white rounded bg-white/5 hover:bg-white/10" title={t('Use template')} onClick={() => setSelected(tpl)}>
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
