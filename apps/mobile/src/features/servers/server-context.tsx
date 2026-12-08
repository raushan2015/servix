import React, { createContext, useContext, type ReactNode } from 'react';
import type { SavedServer } from '@/lib/servers';

interface ServerContextValue {
  serverId: string;
  server: SavedServer;
}

const ServerContext = createContext<ServerContextValue | null>(null);

export function ServerProvider({
  server,
  children,
}: {
  server: SavedServer;
  children: ReactNode;
}) {
  return (
    <ServerContext.Provider value={{ serverId: server.id, server }}>
      {children}
    </ServerContext.Provider>
  );
}

export function useOptionalCurrentServer(): ServerContextValue | null {
  return useContext(ServerContext);
}

export function useCurrentServer(): ServerContextValue {
  const ctx = useContext(ServerContext);
  if (!ctx) {
    throw new Error('useCurrentServer must be used within a ServerProvider');
  }
  return ctx;
}
