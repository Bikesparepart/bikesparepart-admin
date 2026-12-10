'use client';

import { useQuery } from '@tanstack/react-query';
import { KeyRound, Loader2, MoreHorizontal, Pencil, Plus, UserCog, UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog, useConfirm } from '@/components/common/confirm-dialog';
import { Field, FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { useListState } from '@/hooks/use-list-state';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { ADMIN_PASSWORD_HINT, passwordProblem } from '@/lib/passwords';
import { ADMIN_ROLES, type AdminRole, type AdminUser, type Paginated, type RolesResponse } from '@/types/api';

function useRoleLabels() {
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api.get<RolesResponse>('roles'), staleTime: Infinity });
  return new Map((roles.data?.roles ?? []).map((r) => [r.role, r.label]));
}

function AdminForm({ user, onDone }: { user: AdminUser | null; onDone: () => void }) {
  const labels = useRoleLabels();
  const [email, setEmail] = useState(user?.email ?? '');
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [role, setRole] = useState<AdminRole>(user?.role ?? 'SUPPORT_STAFF');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState(false);
  const errors: Record<string, string> = {};
  if (!user && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Enter a valid email';
  if (fullName.trim().length < 2) errors.fullName = 'At least 2 characters';
  const pw = user ? null : passwordProblem(password);
  if (pw) errors.password = pw;

  const save = useAction(
    () => (user ? api.patch<AdminUser>(`users/${user.id}`, { fullName: fullName.trim(), role }) : api.post<AdminUser>('users', { email: email.trim(), fullName: fullName.trim(), role, password })),
    { success: user ? 'Admin updated' : 'Admin created. Share the password with them securely; they should change it after signing in.', invalidate: [['admin-users']], onSuccess: onDone },
  );

  return (
    <form
      className="flex h-full flex-col"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (Object.keys(errors).length === 0) save.mutate(undefined);
      }}
    >
      <SheetHeader>
        <SheetTitle>{user ? `Edit ${user.fullName}` : 'New admin user'}</SheetTitle>
        <SheetDescription>Admins sign in to this portal only. Customer accounts are separate.</SheetDescription>
      </SheetHeader>
      <div className="grid flex-1 content-start gap-4 overflow-y-auto px-4">
        <Field label="Email" htmlFor="au-email" required={!user} error={touched ? errors.email : undefined} hint={user ? 'Email cannot be changed.' : undefined}>
          <Input id="au-email" type="email" value={email} disabled={Boolean(user)} onChange={(e) => setEmail(e.target.value)} maxLength={160} autoComplete="off" />
        </Field>
        <Field label="Full name" htmlFor="au-name" required error={touched ? errors.fullName : undefined}>
          <Input id="au-name" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} />
        </Field>
        <Field label="Role" required>
          <select className="h-8 rounded-lg border bg-transparent px-2 text-sm" value={role} onChange={(e) => setRole(e.target.value as AdminRole)} aria-label="Role">
            {ADMIN_ROLES.map((r) => (
              <option key={r} value={r}>
                {labels.get(r) ?? r}
              </option>
            ))}
          </select>
        </Field>
        {!user ? (
          <Field label="Temporary password" htmlFor="au-pw" required error={touched ? errors.password : undefined} hint={ADMIN_PASSWORD_HINT}>
            <Input id="au-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </Field>
        ) : null}
      </div>
      <SheetFooter>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? <Loader2 className="animate-spin" /> : null}
          {user ? 'Save' : 'Create admin'}
        </Button>
      </SheetFooter>
    </form>
  );
}

function ResetPasswordDialog({ user, onOpenChange }: { user: AdminUser | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={user !== null} onOpenChange={onOpenChange}>
      <DialogContent>{user ? <ResetPasswordBody key={user.id} user={user} onDone={() => onOpenChange(false)} /> : null}</DialogContent>
    </Dialog>
  );
}

function ResetPasswordBody({ user, onDone }: { user: AdminUser; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const problem = password ? passwordProblem(password) : null;
  const reset = useAction(() => api.post(`users/${user.id}/reset-password`, { password }), {
    success: `Password reset for ${user.fullName}. Their existing sessions were signed out.`,
    invalidate: [['admin-users']],
    onSuccess: onDone,
  });
  return (
    <>
      <DialogHeader>
        <DialogTitle>Reset password for {user.fullName}</DialogTitle>
        <DialogDescription>Signs them out everywhere and clears any lockout. Share the new password securely.</DialogDescription>
      </DialogHeader>
      <Field label="New password" htmlFor="rp-pw" error={problem ?? undefined} hint={ADMIN_PASSWORD_HINT}>
        <Input id="rp-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      </Field>
      <DialogFooter>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button disabled={!password || problem !== null || reset.isPending} onClick={() => reset.mutate(undefined)}>
          {reset.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />} Reset password
        </Button>
      </DialogFooter>
    </>
  );
}

function AdminUsersTable() {
  const { admin: me } = useSession();
  const labels = useRoleLabels();
  const list = useListState({ role: '' });
  const query = useQuery({ queryKey: ['admin-users', list.params], queryFn: () => api.get<Paginated<AdminUser>>('users', list.params) });
  const [editing, setEditing] = useState<AdminUser | null | 'new'>(null);
  const [resetting, setResetting] = useState<AdminUser | null>(null);
  const deactivate = useConfirm<AdminUser>();
  const setActive = useAction((v: { user: AdminUser; isActive: boolean }) => api.patch(`users/${v.user.id}`, { isActive: v.isActive }), {
    success: (_r, v) => (v.isActive ? `${v.user.fullName} re-activated` : `${v.user.fullName} deactivated`),
    invalidate: [['admin-users']],
  });
  const rows = query.data?.data ?? [];

  return (
    <>
      <PageHeader
        title="Admin users"
        description="People who can sign in to this portal and what role they have. You cannot deactivate yourself or the last active Super Admin."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus /> Add admin
          </Button>
        }
      />
      <div className="rounded-lg border bg-card">
        <FilterBar>
          <SearchInput value={list.search} onChange={list.setSearch} placeholder="Name or email" />
          <SelectFilter value={list.filters.role} onChange={(v) => list.setFilter('role', v)} options={ADMIN_ROLES.map((r) => ({ value: r, label: labels.get(r) ?? r }))} allLabel="All roles" />
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Last sign-in</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState isLoading={query.isLoading} error={query.error} isEmpty={rows.length === 0} columns={5} onRetry={() => void query.refetch()} empty={<EmptyState icon={UserCog} title="No admins match" />} />
            {rows.map((u) => {
              const locked = u.lockedUntil && new Date(u.lockedUntil) > new Date();
              return (
                <TableRow key={u.id}>
                  <TableCell>
                    <span className="font-medium">{u.fullName}</span>
                    {u.id === me.id ? <span className="ml-2 text-xs text-muted-foreground">(you)</span> : null}
                    <span className="block text-xs text-muted-foreground">{u.email}</span>
                  </TableCell>
                  <TableCell>{u.roleLabel}</TableCell>
                  <TableCell className="text-xs">{formatDateTime(u.lastLoginAt)}</TableCell>
                  <TableCell>
                    <StatusBadge status={u.isActive ? 'active' : 'inactive'} label={u.isActive ? 'Active' : 'Deactivated'} />
                    {locked ? <StatusBadge status="locked" label="Locked" tone="warning" className="ml-1" /> : null}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${u.fullName}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setEditing(u)}>
                          <Pencil /> Edit name / role
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setResetting(u)}>
                          <KeyRound /> Reset password
                        </DropdownMenuItem>
                        {u.id !== me.id ? (
                          <>
                            <DropdownMenuSeparator />
                            {u.isActive ? (
                              <DropdownMenuItem variant="destructive" onSelect={() => deactivate.ask(u)}>
                                <UserMinus /> Deactivate
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem onSelect={() => setActive.mutate({ user: u, isActive: true })}>
                                <UserPlus /> Re-activate
                              </DropdownMenuItem>
                            )}
                          </>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      </div>
      <Sheet open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <SheetContent className="w-full sm:max-w-md">
          {editing !== null ? <AdminForm key={editing === 'new' ? 'new' : editing.id} user={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
        </SheetContent>
      </Sheet>
      <ResetPasswordDialog user={resetting} onOpenChange={(o) => !o && setResetting(null)} />
      <ConfirmDialog
        open={deactivate.open}
        onOpenChange={deactivate.onOpenChange}
        title={`Deactivate ${deactivate.target?.fullName ?? ''}?`}
        description="They are signed out and can no longer sign in. Their audit history is kept. You can re-activate them later."
        confirmLabel="Deactivate"
        destructive
        onConfirm={() => setActive.mutateAsync({ user: deactivate.target!, isActive: false })}
      />
    </>
  );
}

export default function AdminUsersPage() {
  return (
    <RequirePermission permissions={['admins.manage']}>
      <AdminUsersTable />
    </RequirePermission>
  );
}
