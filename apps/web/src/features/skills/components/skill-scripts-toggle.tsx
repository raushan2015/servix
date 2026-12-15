// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Toggle } from '@/components/form/toggle';
import { useSetSkillScripts } from '../api/actions/use-set-skill-scripts';
import { t } from '@/lib/i18n';

/** Organization switch: install skills with their scripts (third-party code the agents may run). */
export function SkillScriptsToggle({ allow, canManage }: { allow: boolean; canManage: boolean }) {
  const set = useSetSkillScripts();
  return (
    <div className="flex items-center gap-[0.7rem] rounded-[0.5rem] border border-line bg-panel px-[0.8rem] py-[0.5rem]">
      <div className="min-w-0">
        <p className="text-[0.8rem] font-medium text-white">{t('Skill scripts')} {allow ? 'on' : 'off'}</p>
        <p className="text-[0.7rem] text-ink-2">{allow ? t('Python, shell and JS helpers are installed with skills.') : t('Skills are installed without their scripts; SKILL.md says so.')}</p>
      </div>
      <Toggle checked={allow} disabled={!canManage || set.isPending} onChange={(v) => set.mutate(v)} label={t('Allow skill scripts')} />
    </div>
  );
}
