'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { redirectToLogin, request } from '@/lib/api';
import type { AdminProfile, Permission } from '@/types/api';

interface SessionValue {
  admin: AdminProfile;
  can: (...permissions: Permission[]) => boolean;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export const SESSION_KEY = ['session'] as const;

/** Loads the signed-in admin. Permissions here only shape the UI; the API enforces them. */
export function useSessionQuery() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: () => request<AdminProfile>('/api/auth/session'),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function SessionProvider({ admin, children }: { admin: AdminProfile; children: ReactNode }) {
  const queryClient = useQueryClient();
  const can = useCallback((...permissions: Permission[]) => permissions.every((p) => admin.permissions.includes(p)), [admin.permissions]);
  const signOut = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST', headers: { 'x-bsp-admin': '1' }, credentials: 'same-origin' }).catch(() => undefined);
    queryClient.clear();
    // Full navigation so proxy.ts sees the cleared cookies.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/login');
  }, [queryClient]);
  const value = useMemo(() => ({ admin, can, signOut }), [admin, can, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}

export { redirectToLogin };
