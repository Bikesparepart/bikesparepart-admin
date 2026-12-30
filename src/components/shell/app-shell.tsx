'use client';

import { Loader2 } from 'lucide-react';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { ErrorState } from '@/components/common/page';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { SessionProvider, useSessionQuery } from '@/hooks/use-session';
import { ApiError, redirectToLogin, refreshSession } from '@/lib/api';
import { Brand, SectionTabs, SidebarNav } from './sidebar';
import { Topbar } from './topbar';

/** Loads the admin's session (refreshing once if the access token expired) before rendering the portal. */
export function AppShell({ children }: { children: ReactNode }) {
  const session = useSessionQuery();
  const [mobileNav, setMobileNav] = useState(false);
  const { error, refetch } = session;

  useEffect(() => {
    if (!(error instanceof ApiError) || error.status !== 401) return;
    let cancelled = false;
    void refreshSession().then((ok) => {
      if (cancelled) return;
      if (ok) void refetch();
      else redirectToLogin();
    });
    return () => {
      cancelled = true;
    };
  }, [error, refetch]);

  if (!session.data) {
    const waiting = session.isLoading || (error instanceof ApiError && error.status === 401);
    return (
      <div className="flex min-h-screen items-center justify-center">
        {waiting ? (
          <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading" />
        ) : (
          <ErrorState error={error} onRetry={() => void refetch()} />
        )}
      </div>
    );
  }

  return (
    <SessionProvider admin={session.data}>
      <div className="flex min-h-screen">
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r bg-white lg:flex">
          <Brand />
          <div className="flex flex-1 flex-col overflow-y-auto">
            <Suspense>
              <SidebarNav />
            </Suspense>
          </div>
        </aside>
        <Sheet open={mobileNav} onOpenChange={setMobileNav}>
          <SheetContent side="left" className="w-64 p-0">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SheetDescription className="sr-only">Admin portal sections</SheetDescription>
            <Brand />
            <div className="flex flex-1 flex-col overflow-y-auto">
              <Suspense>
                <SidebarNav onNavigate={() => setMobileNav(false)} />
              </Suspense>
            </div>
          </SheetContent>
        </Sheet>
        <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
          <Topbar onOpenMenu={() => setMobileNav(true)} />
          <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 lg:px-8">
            <Suspense>
              <SectionTabs />
            </Suspense>
            {children}
          </main>
        </div>
      </div>
    </SessionProvider>
  );
}
