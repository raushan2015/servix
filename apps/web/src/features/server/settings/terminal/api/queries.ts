'use client';

import type { TerminalSessions } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const TERMINAL_SESSIONS = ['server', 'terminal', 'sessions'] as const;

/** The server's own shell and its tmux sessions; asked again every ten seconds (sessions end from inside too). */
export const useTerminalSessions = () => useQuery({ queryKey: TERMINAL_SESSIONS, queryFn: () => api<TerminalSessions>('/server/terminal/sessions'), refetchInterval: 10_000 });
