'use client';

import type { SkillSettings } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSkills } from '../invalidate';

/** The skills on the server: every AI agent there finds them. */
export function useSetInstalledSkills() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (skills: string[]) => api<SkillSettings>('/skills/installed', { method: 'PUT', body: JSON.stringify({ skills }) }),
    onSuccess: () => invalidateSkills(qc),
  });
}
