// Author: RAUSHAN KUMAR CHAUDHARY
import { useState } from 'react';
import { useBuilds } from './api/use-builds';
import { useBuildProjects } from './api/use-build-projects';
import { useSaveBuilds } from './api/use-save-builds';
import { usePolicyField } from './use-policy-field';

export function useBuildSetup(serverId: string) {
  const [open, changeOpen] = useState(false);
  const [session, setSession] = useState(0);
  function setOpen(next: boolean) {
    if (next) setSession(value => value + 1);
    changeOpen(next);
  }
  const query = useBuilds(serverId);
  const view = query.data;
  const projects = useBuildProjects(serverId, open);
  const save = useSaveBuilds(serverId);
  const list = projects.data ?? [];
  const settings = view?.settings;
  const initial = settings?.revision ? settings.repositories : list.filter(p => p.previous).map(p => p.name);
  const [selected, select] = usePolicyField(String(settings?.revision) + '-' + session, initial);
  const toggle = (name: string) => select(selected.includes(name) ? selected.filter(n => n !== name) : [...selected, name]);
  function submit(enabled: boolean) {
    if (!view || !settings) return;
    save.mutate({
      revision: settings.revision, enabled, repositories: enabled ? selected : settings.repositories,
      replaceLegacy: enabled && view.legacy, configureDefaults: enabled && view.needsDefaults,
    }, { onSuccess: () => setOpen(false) });
  }
  return { view, open, setOpen, projects, list, selected, select, toggle, submit, save, failed: query.isError };
}
