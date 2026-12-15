// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StackTemplate } from '@servix/types';
import { Button } from '@servix/ui';
import { CircleCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, TextArea, TextInput } from '@/components/form/fields';
import { ApiError } from '@/lib/api';
import { useDeployStack } from '../../api/actions/use-deploy-stack';
import { t } from '@/lib/i18n';

export type DeploySource = { kind: 'template'; template: StackTemplate } | { kind: 'git' } | { kind: 'custom' };

/** Deploy a stack; after it's up, show URLs and generated passwords once. */
export function DeployStackDialog({ source, onClose }: { source: DeploySource; onClose: () => void }) {
  const deploy = useDeployStack();
  const [name, setName] = useState(source.kind === 'template' ? source.template.key : '');
  const [basePort, setBasePort] = useState('18080');
  const [gitUrl, setGitUrl] = useState('');
  const [compose, setCompose] = useState('services:\n  web:\n    image: nginx:alpine\n    ports: ["18090:80"]\n');
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<{ notes: string[]; output: string } | null>(null);
  const title = source.kind === 'template' ? `Deploy ${source.template.name}` : source.kind === 'git' ? 'Deploy from Git' : 'Deploy custom stack';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    try {
      const r = await deploy.mutateAsync(
        source.kind === 'template'
          ? { name, source: 'template', template: source.template.key, basePort: Number(basePort) }
          : source.kind === 'git'
            ? { name, source: 'git', gitUrl }
            : { name, source: 'custom', compose },
      );
      setDone(r);
    } catch (err) {
      if (err instanceof Error && err.message === 'Cancelled') return;
      setError(err instanceof ApiError ? err.message : t('Deployment failed'));
    }
  }

  if (done) {
    return (
      <Dialog title={t('{name} is running', { name })} width="36rem" onClose={onClose} footer={<Button variant="solid" onClick={onClose} className="h-[2.3rem] px-[1.2rem]">{t('Done')}</Button>}>
        <p className="flex items-center gap-[0.5rem] text-[0.86rem] text-green">
          <CircleCheck className="h-[1rem] w-[1rem]" /> {t("Deployed. Save these details — passwords are shown only now (they are also in the stack's .env on the server).")}
        </p>
        <ul className="mt-[0.7rem] space-y-[0.3rem] font-mono text-[0.8rem] text-ink">
          {done.notes.map((n) => (
            <li key={n}>{n.replace('<server>', typeof window === 'undefined' ? 'server' : window.location.hostname)}</li>
          ))}
        </ul>
        <pre className="scrollbar-thin mt-[0.8rem] max-h-[10rem] overflow-auto rounded-[0.4rem] bg-[#020b18] p-[0.5rem] text-[0.66rem] text-ink-2">{done.output}</pre>
      </Dialog>
    );
  }

  return (
    <Dialog
      title={title}
      subtitle={source.kind === 'template' ? `${source.template.description} — ${source.template.services.join(', ')}` : t('Files go to the stacks folder on the server, then docker compose up -d.')}
      width="36rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {t('Cancel')}
          </Button>
          <Button type="submit" form="deploy-stack" variant="solid" disabled={deploy.isPending} className="h-[2.3rem] px-[1.2rem]">
            {deploy.isPending ? t('Deploying… (pulling images)') : t('Deploy')}
          </Button>
        </>
      }
    >
      <form id="deploy-stack" onSubmit={onSubmit} className="space-y-[0.85rem]">
        <Field label={t('Stack name')} hint={t('Lowercase letters, digits, - and _')}>
          <TextInput data-autofocus value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {source.kind === 'template' && (
          <Field label={t('First host port')} hint={t('Uses {portCount} ports from here ({basePort}–{v3}); the server checks they are free.', { portCount: source.template.portCount, basePort, v3: Number(basePort) + source.template.portCount - 1 })}>
            <TextInput value={basePort} onChange={(e) => setBasePort(e.target.value.replace(/\D/g, ''))} inputMode="numeric" />
          </Field>
        )}
        {source.kind === 'git' && (
          <Field label={t('Repository (https)')} hint={t('Needs a compose.yml or docker-compose.yml at its root')}>
            <TextInput value={gitUrl} onChange={(e) => setGitUrl(e.target.value)} placeholder={t('https://github.com/org/repo.git')} />
          </Field>
        )}
        {source.kind === 'custom' && (
          <Field label={t('docker-compose.yml')}>
            <TextArea rows={12} value={compose} onChange={(e) => setCompose(e.target.value)} className="min-h-[14rem] font-mono text-[0.76rem]" spellCheck={false} />
          </Field>
        )}
        {error && <pre className="max-h-[10rem] overflow-auto text-[0.76rem] whitespace-pre-wrap text-red">{error}</pre>}
      </form>
    </Dialog>
  );
}
