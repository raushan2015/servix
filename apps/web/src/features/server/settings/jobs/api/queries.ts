'use client';

import type { JobRun, JobsOverview } from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

const K = qk.jobs;

export const useJobsOverview = () => useQuery({ queryKey: K.overview, queryFn: () => api<JobsOverview>('/server/jobs'), refetchInterval: 30_000 });
export const useJobRuns = (id: string | null, limit = 5) =>
  useQuery({ queryKey: K.runs(id ?? '', limit), queryFn: () => api<JobRun[]>(`/server/jobs/runs?id=${encodeURIComponent(id!)}&limit=${limit}`), enabled: !!id, refetchInterval: 15_000, placeholderData: keepPreviousData });
export const useJobOutput = (id: string | null, run: string | null) =>
  useQuery({ queryKey: K.output(id ?? '', run ?? ''), queryFn: () => api<{ text: string; truncated: boolean }>(`/server/jobs/output?id=${id}&run=${run}`), enabled: !!id && !!run, retry: false });
