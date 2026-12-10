'use client';

import { useQuery } from '@tanstack/react-query';
import { Check, Minus } from 'lucide-react';
import { ErrorState, PageHeader, RequirePermission } from '@/components/common/page';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import type { Permission, RolesResponse } from '@/types/api';

const PERMISSION_LABEL: Record<Permission, string> = {
  'dashboard.read': 'View dashboard',
  'catalog.read': 'View catalogue',
  'catalog.write': 'Edit catalogue, images and fitment',
  'pricing.read': 'View prices',
  'pricing.write': 'Change prices',
  'pricing.cost': 'See purchase cost and margins',
  'inventory.read': 'View stock',
  'inventory.write': 'Change stock',
  'marketing.read': 'View coupons and promotions',
  'marketing.write': 'Edit coupons and promotions',
  'orders.read': 'View orders',
  'orders.write': 'Change order status',
  'customers.read': 'View customer contact details',
  'customers.write': 'Enable / disable customer accounts',
  'reports.read': 'View reports',
  'admins.manage': 'Manage admin users',
  'audit.read': 'View audit logs',
};

function RolesMatrix() {
  const query = useQuery({ queryKey: ['roles'], queryFn: () => api.get<RolesResponse>('roles'), staleTime: Infinity });
  return (
    <>
      <PageHeader
        title="Roles & permissions"
        description="Roles are defined in the API and enforced on every request. Assign a role to an admin on the Admin Users page. Changing what a role can do requires a code change and deployment."
      />
      {query.isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : query.error || !query.data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-56">Permission</TableHead>
                {query.data.roles.map((r) => (
                  <TableHead key={r.role} className="text-center whitespace-nowrap">
                    {r.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.permissions.map((p) => (
                <TableRow key={p}>
                  <TableCell>
                    {PERMISSION_LABEL[p] ?? p}
                    <span className="block font-mono text-xs text-muted-foreground">{p}</span>
                  </TableCell>
                  {query.data.roles.map((r) => (
                    <TableCell key={r.role} className="text-center">
                      {r.permissions.includes(p) ? <Check className="mx-auto size-4 text-emerald-600" aria-label="Allowed" /> : <Minus className="mx-auto size-4 text-slate-300" aria-label="Not allowed" />}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}

export default function RolesPage() {
  return (
    <RequirePermission permissions={['admins.manage']}>
      <RolesMatrix />
    </RequirePermission>
  );
}
