'use client';

import { CheckCircle2, Loader2, LogOut, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Field } from '@/components/common/filters';
import { useStorageStatus } from '@/components/common/image-upload';
import { DetailList, PageHeader, Section } from '@/components/common/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-session';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { ADMIN_PASSWORD_HINT, passwordProblem } from '@/lib/passwords';

function ProfileSection() {
  const { admin, signOut } = useSession();
  return (
    <Section
      title="Your account"
      description="Your name, email and role are managed by a Super Admin on the Admin Users page."
      actions={
        <Button variant="outline" size="sm" onClick={() => void signOut()}>
          <LogOut /> Sign out
        </Button>
      }
    >
      <DetailList
        items={[
          { label: 'Name', value: admin.fullName },
          { label: 'Email', value: admin.email },
          { label: 'Role', value: admin.roleLabel },
          { label: 'Previous sign-in', value: admin.lastLoginAt ? formatDateTime(admin.lastLoginAt) : 'First sign-in' },
        ]}
      />
      <div className="mt-4">
        <p className="mb-2 text-xs text-muted-foreground">Permissions granted by your role</p>
        <div className="flex flex-wrap gap-1.5">
          {admin.permissions.map((p) => (
            <Badge key={p} variant="secondary" className="font-mono text-[11px]">
              {p}
            </Badge>
          ))}
        </div>
      </div>
    </Section>
  );
}

function ChangePasswordSection() {
  const { signOut } = useSession();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);

  const errors = {
    current: current ? null : 'Enter your current password',
    next: passwordProblem(next) ?? (next && next === current ? 'The new password must differ from the current one' : null),
    confirm: confirm === next ? null : 'Passwords do not match',
  };
  const valid = !errors.current && !errors.next && !errors.confirm;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!valid) return;
    setPending(true);
    try {
      await api.post('auth/change-password', { currentPassword: current, newPassword: next });
      // The API revokes the refresh token, so this session cannot be renewed: sign in again now.
      toast.success('Password changed. Please sign in with your new password.');
      await signOut();
    } catch (error) {
      toast.error(errorMessage(error));
      setPending(false);
    }
  }

  return (
    <Section title="Change password" description="After the change you are signed out everywhere and must sign in again with the new password.">
      <form onSubmit={(e) => void submit(e)} className="grid max-w-md gap-4" noValidate>
        <Field label="Current password" htmlFor="cp-current" required error={touched ? (errors.current ?? undefined) : undefined}>
          <Input id="cp-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} maxLength={72} />
        </Field>
        <Field label="New password" htmlFor="cp-new" required hint={ADMIN_PASSWORD_HINT} error={touched ? (errors.next ?? undefined) : undefined}>
          <Input id="cp-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} maxLength={72} />
        </Field>
        <Field label="Confirm new password" htmlFor="cp-confirm" required error={touched ? (errors.confirm ?? undefined) : undefined}>
          <Input id="cp-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} maxLength={72} />
        </Field>
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null} Change password
          </Button>
        </div>
      </form>
    </Section>
  );
}

function StorageSection() {
  const status = useStorageStatus();
  let body;
  if (status.isLoading) body = <Skeleton className="h-5 w-64" />;
  else if (status.error) body = <p className="text-sm text-destructive">Could not check image storage: {errorMessage(status.error)}</p>;
  else if (status.data?.enabled)
    body = (
      <p className="flex items-center gap-2 text-sm">
        <CheckCircle2 className="size-4 text-success" /> Product and banner images are stored in Supabase Storage.
      </p>
    );
  else
    body = (
      <p className="flex items-start gap-2 text-sm">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
        <span>
          Image uploads are disabled because the API has no storage configured. Set <code>SUPABASE_URL</code>, <code>SUPABASE_SERVICE_ROLE_KEY</code> and{' '}
          <code>SUPABASE_STORAGE_BUCKET</code> on the API server. Images are never written to the API server&apos;s own disk.
        </span>
      </p>
    );
  return (
    <Section title="Image storage" description="Reported by the API.">
      {body}
    </Section>
  );
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Your account and the portal's connection to the API." />
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="grid content-start gap-6">
          <ProfileSection />
          <StorageSection />
        </div>
        <ChangePasswordSection />
      </div>
    </>
  );
}
