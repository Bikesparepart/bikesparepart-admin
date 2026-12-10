'use client';

import { AlertTriangle, Inbox, Lock, RefreshCw, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { TableCell, TableRow } from '@/components/ui/table';
import { useSession } from '@/hooks/use-session';
import { ApiError, errorMessages } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Permission } from '@/types/api';

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Section({ title, description, actions, children, className }: { title?: string; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-lg border bg-card', className)}>
      {title || actions ? (
        <div className="flex flex-wrap items-start justify-between gap-2 border-b px-4 py-3">
          <div>
            {title ? <h2 className="text-sm font-semibold">{title}</h2> : null}
            {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }: { icon?: LucideIcon; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-muted">
        <Icon className="size-5 text-muted-foreground" />
      </div>
      <p className="text-sm font-medium">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  const forbidden = error instanceof ApiError && error.status === 403;
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-destructive/10">
        {forbidden ? <Lock className="size-5 text-destructive" /> : <AlertTriangle className="size-5 text-destructive" />}
      </div>
      <p className="text-sm font-medium">{forbidden ? 'Access denied' : 'Could not load this data'}</p>
      <ul className="mt-1 max-w-md text-sm text-muted-foreground">
        {errorMessages(error).map((message) => (
          <li key={message}>{message}</li>
        ))}
      </ul>
      {onRetry && !forbidden ? (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw /> Try again
        </Button>
      ) : null}
    </div>
  );
}

/** Rendered instead of a page when the admin's role lacks the permission. */
export function RequirePermission({ permissions, children }: { permissions: Permission[]; children: ReactNode }) {
  const { can } = useSession();
  if (!can(...permissions)) {
    return (
      <EmptyState
        icon={Lock}
        title="You don't have access to this page"
        description="Your role does not include this area. Ask a Super Admin if you need access."
      />
    );
  }
  return <>{children}</>;
}

export function TableSkeleton({ rows = 6, columns }: { rows?: number; columns: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, row) => (
        <TableRow key={row}>
          {Array.from({ length: columns }, (_, col) => (
            <TableCell key={col}>
              <Skeleton className="h-4 w-full max-w-40" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

/** Loading / error / empty states for a table body. Returns null when rows should render. */
export function TableState({
  isLoading,
  error,
  isEmpty,
  columns,
  onRetry,
  empty,
}: {
  isLoading: boolean;
  error: unknown;
  isEmpty: boolean;
  columns: number;
  onRetry?: () => void;
  empty: ReactNode;
}) {
  if (isLoading) return <TableSkeleton columns={columns} />;
  if (error)
    return (
      <TableRow>
        <TableCell colSpan={columns}>
          <ErrorState error={error} onRetry={onRetry} />
        </TableCell>
      </TableRow>
    );
  if (isEmpty)
    return (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={columns}>{empty}</TableCell>
      </TableRow>
    );
  return null;
}

export function StatCard({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'default' | 'warning' | 'danger' | 'success' }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p
        className={cn(
          'mt-1 text-2xl font-semibold tabular-nums',
          tone === 'warning' && 'text-amber-600',
          tone === 'danger' && 'text-brand',
          tone === 'success' && 'text-emerald-600',
        )}
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function DetailList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 text-sm break-words">{item.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
