// Author: RAUSHAN KUMAR CHAUDHARY
import { Calculator, ChevronDown, FileArchive, Film, FlaskConical, Image, Sigma } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { t } from '@/lib/i18n';
import { useDryRunLogicalPlan, useSubmitLogicalPlan } from '../api/actions/use-phase5-actions';
import { BuildsPanel } from '../components/builds-panel';
import { previewText, planState } from './model';
import { RecentTasks } from './recent-tasks';
import { button, choice, heading, panel, primary } from './styles';
import { examples, exampleSpec, type Example } from './task-spec';
import { useComputeAccess } from './use-compute-access';

const icons = { image_processing: Image, media_processing: Film, file_processing: FileArchive, scientific_processing: Calculator, dataset_processing: Sigma };

export function TaskPicker() {
  const { builds, allowed } = useComputeAccess();
  const [expanded, setExpanded] = useState(false);
  const [task, choose] = useState<Example>('image_processing');
  const [local, setLocal] = useState(false);
  const preview = useDryRunLogicalPlan();
  const submit = useSubmitLogicalPlan();
  const busy = preview.isPending || submit.isPending;
  const labels = examples(t);
  const spec = exampleSpec(task, t('Sample · {name}', { name: labels[task] }), 24, local, false);
  function reset() { preview.reset(); submit.reset(); }
  return <div className="grid items-start gap-5 md:grid-cols-[3fr_2fr]">
    <div className="min-w-0 space-y-5">
      {builds && <BuildsPanel />}
      {allowed('compute:assistance:monitor') && <section className={panel}>
        <h2 className={heading}>
          <button type="button" className="flex min-h-11 w-full flex-nowrap items-center gap-3 text-start hover:text-brand-2"
            aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <FlaskConical className="size-6 shrink-0 text-brand-2" />
            <span>{t('Run a quick test')}</span>
            <ChevronDown className={'ms-auto size-5 shrink-0 transition-transform ' + (expanded ? 'rotate-180' : '')} />
          </button>
        </h2>
        <p>{t('See how Servix runs a task using built-in examples. Your files stay untouched.')}</p>
        {expanded && <div className="space-y-4 border-t border-line-strong pt-4">
          <fieldset disabled={busy} className="min-w-0">
            <legend className="mb-3 font-semibold text-ink">{t('Choose a test')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(labels) as Example[]).map(id => {
                const Icon = icons[id];
                return <button key={id} aria-pressed={id === task} className={choice(id === task) + ' justify-start! text-start!'}
                  onClick={() => { reset(); choose(id); }}><Icon className="size-5 shrink-0 text-brand-2" />{labels[id]}</button>;
              })}
            </div>
          </fieldset>
          <fieldset disabled={busy}>
            <legend className="mb-3 font-semibold text-ink">{t('Where should it run?')}</legend>
            <div className="flex flex-wrap gap-2">
              {[false, true].map(value => <button key={String(value)} className={choice(value === local)}
                aria-pressed={value === local} onClick={() => { reset(); setLocal(value); }}>
                {value ? t('This server only') : t('Automatic')}</button>)}
            </div>
            {!local && <p className="mt-2 text-sm">{t('Servix can use connected servers when they can help.')}</p>}
          </fieldset>
          {preview.data && !submit.data && <p role="status">{previewText(preview.data, t)}</p>}
          {submit.data && <p role="status">{submit.data.name} · {planState(submit.data, t)}</p>}
          {(preview.error || submit.error) && <p role="alert" className="text-amber">{(preview.error ?? submit.error)?.message}</p>}
          <div className="flex flex-wrap gap-3">
            <button className={preview.data?.compatible ? button : primary} disabled={busy}
              onClick={() => { reset(); preview.mutate(spec); }}>{preview.isPending ? t('Checking…') : t('Preview plan')}</button>
            {allowed('compute:plans:manage') && preview.data?.compatible && !submit.isSuccess &&
              <button className={primary} disabled={busy} onClick={() => submit.mutate({ ...spec, executeSynchronously: true })}>
                {submit.isPending ? t('Running') : t('Start test')}</button>}
          </div>
        </div>}
      </section>}
    </div>
    <div className="min-w-0 space-y-3">
      <RecentTasks />
      {allowed('compute:workloads:read') && <Link href="/compute/workloads" className={button}>{t('Manage tasks')}</Link>}
    </div>
  </div>;
}
