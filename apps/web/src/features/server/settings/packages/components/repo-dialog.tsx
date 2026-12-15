// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { PackageRepo } from '@servix/types';
import { useState } from 'react';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { t } from '@/lib/i18n';

export interface RepoForm {
  url: string;
  name?: string;
  type?: string;
  suites?: string[];
  components?: string[];
  key?: string;
}

const words = (s: string) => s.split(/[\s,]+/).filter(Boolean);

/** Add or edit a repository; the fields follow the host's package manager. */
export function RepoDialog({ pm, repo, onSave, onClose }: { pm: string | null; repo?: PackageRepo; onSave: (r: RepoForm) => Promise<unknown>; onClose: () => void }) {
  const apt = pm === 'apt';
  const [url, setUrl] = useState(repo?.url ?? '');
  const [name, setName] = useState(repo?.name ?? '');
  const [type, setType] = useState(repo?.type === 'deb-src' ? 'deb-src' : 'deb');
  const [suites, setSuites] = useState(repo?.suites.join(' ') ?? '');
  const [components, setComponents] = useState(repo?.components.join(' ') ?? '');
  const [key, setKey] = useState(repo?.key && repo.key !== 'inline' ? repo.key : '');
  return (
    <FormDialog
      id="repo"
      title={repo ? t('Edit Repository') : t('Add Repository')}
      subtitle={repo ? repo.file : t('Written to the package manager’s own configuration on this server.')}
      submit={repo ? t('Save Repository') : t('Add Repository')}
      disabled={!url.trim() || (apt && !suites.trim())}
      onSubmit={() => onSave({ url: url.trim(), name: name.trim() || undefined, key: key.trim() || undefined, ...(apt ? { type, suites: words(suites), components: words(components) } : {}) })}
      onClose={onClose}
    >
      <Field label={t('Repository URL')} required>
        <TextInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder={apt ? 'https://download.docker.com/linux/ubuntu' : 'https://…'} autoFocus />
      </Field>
      {pm !== 'apk' && (
        <Field label={t('Name')} hint={apt ? t('Shown in the list; also names the new sources file.') : t('The repository id.')}>
          <TextInput value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
      )}
      {apt && (
        <>
          <Field label={t('Type')}>
            <SelectInput value={type} onChange={(e) => setType(e.target.value)}>
              <option value="deb">{t('deb (binary packages)')}</option>
              <option value="deb-src">{t('deb-src (sources)')}</option>
            </SelectInput>
          </Field>
          <Field label={t('Suites')} required hint={t('For example: noble noble-updates')}>
            <TextInput value={suites} onChange={(e) => setSuites(e.target.value)} />
          </Field>
          <Field label={t('Components')} hint={t('For example: main universe (leave empty for flat repositories)')}>
            <TextInput value={components} onChange={(e) => setComponents(e.target.value)} />
          </Field>
        </>
      )}
      {(apt || pm === 'dnf' || pm === 'yum' || pm === 'zypper') && (
        <Field label={t('Signing key')} hint={apt ? t('Key file on the server (add it under Repository Keys first), e.g. /etc/apt/keyrings/docker.asc') : t('https URL or file path of the GPG key')}>
          <TextInput value={key} onChange={(e) => setKey(e.target.value)} />
        </Field>
      )}
    </FormDialog>
  );
}
