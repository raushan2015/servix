// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/form/form-dialog';
import { Field, SelectInput, TextArea, TextInput } from '@/components/form/fields';
import { useCreateService } from '../../api/actions/use-create-service';
import type { ServiceTemplate } from '../../service-templates';
import { t as tr } from '@/lib/i18n';

type Restart = 'always' | 'on-failure' | 'no';

/** Custom Service / Service Templates: a systemd unit for an application, previewed before it is written. */
export function CustomServiceDialog({ template, runtimes, taken, onDone, onClose }: { template?: ServiceTemplate; runtimes: Record<string, string>; taken: string[]; onDone: (name: string, started: boolean) => void; onClose: () => void }) {
  const create = useCreateService();
  const t = template?.make((b) => runtimes[b] ?? `/usr/bin/${b}`);
  const [name, setName] = useState(t?.name ?? '');
  const [description, setDescription] = useState(t?.description ?? '');
  const [execStart, setExecStart] = useState(t?.execStart ?? '');
  const [workingDirectory, setWd] = useState(t?.workingDirectory ?? '');
  const [user, setUser] = useState('');
  const [environment, setEnv] = useState(t?.environment ?? '');
  const [restart, setRestart] = useState<Restart>(t?.restart ?? 'on-failure');
  const [after, setAfter] = useState(t?.after ?? 'network-online.target');
  const [enable, setEnable] = useState(true);
  const [start, setStart] = useState(true);
  const env = environment.split('\n').map((l) => l.trim()).filter(Boolean);
  const nameErr = name && !/^[a-z0-9][a-z0-9_.-]{0,62}$/.test(name) ? 'Lower-case letters, digits, "-", "_" and "."' : taken.includes(name) ? 'A service with this name exists' : undefined;
  const cmdErr = execStart && !execStart.startsWith('/') ? 'Start with an absolute path' : undefined;
  const envErr = env.find((e) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(e));
  const preview = [
    '[Unit]',
    `Description=${description || name}`,
    `After=${after || 'network-online.target'}`,
    '',
    '[Service]',
    `ExecStart=${execStart}`,
    ...(workingDirectory ? [`WorkingDirectory=${workingDirectory}`] : []),
    ...(user ? [`User=${user}`] : []),
    ...env.map((e) => `Environment=${e}`),
    `Restart=${restart}`,
    '',
    '[Install]',
    'WantedBy=multi-user.target',
  ].join('\n');
  return (
    <FormDialog
      id="custom-service"
      title={template ? tr('New {label}', { label: template.label }) : tr('Create Custom Service')}
      subtitle={tr('Written to /etc/systemd/system/{v1}.service', { v1: name || '<name>' })}
      submit={tr('Create Service')}
      width="44rem"
      disabled={!name || !execStart || !!nameErr || !!cmdErr || !!envErr || create.isPending}
      onSubmit={() => create.mutateAsync({ name, description: description || name, execStart, workingDirectory, user, environment: env, restart, after, enable, start }).then((r) => onDone(r.name, start))}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-[0.75rem]">
        <Field label={tr('Service name')} error={nameErr} required>
          <TextInput data-autofocus value={name} onChange={(e) => setName(e.target.value.toLowerCase().trim())} placeholder={tr('my-app')} invalid={!!nameErr} />
        </Field>
        <Field label={tr('Description')}>
          <TextInput value={description} onChange={(e) => setDescription(e.target.value)} placeholder={tr('My application')} />
        </Field>
        <div className="lg:col-span-2">
          <Field label={tr('Command (ExecStart)')} error={cmdErr} hint={tr('Full path to the program, then its arguments')} required>
            <TextInput value={execStart} onChange={(e) => setExecStart(e.target.value)} placeholder={tr('/usr/bin/node /srv/app/index.js')} invalid={!!cmdErr} className="font-mono text-[0.8rem]" />
          </Field>
        </div>
        <Field label={tr('Working directory')}>
          <TextInput value={workingDirectory} onChange={(e) => setWd(e.target.value)} placeholder={tr('/srv/app')} />
        </Field>
        <Field label={tr('Run as user')} hint={tr('Empty runs it as root')}>
          <TextInput value={user} onChange={(e) => setUser(e.target.value.trim())} placeholder={tr('www-data')} />
        </Field>
        <Field label={tr('Restart')}>
          <SelectInput value={restart} onChange={(e) => setRestart(e.target.value as Restart)}>
            <option value="always">{tr('Always')}</option>
            <option value="on-failure">{tr('On failure')}</option>
            <option value="no">{tr('Never')}</option>
          </SelectInput>
        </Field>
        <Field label={tr('Start after')}>
          <TextInput value={after} onChange={(e) => setAfter(e.target.value)} placeholder={tr('network-online.target')} />
        </Field>
        <Field label={tr('Environment (KEY=value per line)')} error={envErr ? `"${envErr}" is not KEY=value` : undefined}>
          <TextArea value={environment} onChange={(e) => setEnv(e.target.value)} rows={4} placeholder={tr('NODE_ENV=production')} className="font-mono text-[0.78rem]" />
        </Field>
        <Field label={tr('Unit file preview')}>
          <pre className="h-[5.9rem] overflow-auto rounded-[0.4rem] border border-line-strong bg-[#040f22] p-[0.45rem] font-mono text-[0.64rem] leading-[0.9rem] text-ink">{preview}</pre>
        </Field>
        <div className="lg:col-span-2 flex gap-[1.4rem] text-[0.8rem] text-ink">
          <label className="flex items-center gap-[0.45rem]">
            <input type="checkbox" checked={enable} onChange={(e) => setEnable(e.target.checked)} className="accent-brand" /> {tr('Start at boot')}
          </label>
          <label className="flex items-center gap-[0.45rem]">
            <input type="checkbox" checked={start} onChange={(e) => setStart(e.target.checked)} className="accent-brand" /> {tr('Start now')}
          </label>
        </div>
      </div>
    </FormDialog>
  );
}
