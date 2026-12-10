'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field } from '@/components/common/filters';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});
type Values = z.infer<typeof schema>;

/** Only same-site relative paths are allowed as post-login destinations. */
function safeNext(): string {
  const next = new URLSearchParams(window.location.search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : '/';
}

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  async function submit(values: Values) {
    setError(null);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-bsp-admin': '1' },
        body: JSON.stringify(values),
        credentials: 'same-origin',
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { message?: string | string[] };
        const message = Array.isArray(body.message) ? body.message.join(' ') : body.message;
        setError(response.status === 429 ? 'Too many attempts. Wait a minute and try again.' : (message ?? 'Sign-in failed'));
        return;
      }
      // Full navigation so the proxy sees the new session cookie.
      window.location.assign(safeNext());
    } catch {
      setError('Network error. Check your connection and try again.');
    }
  }

  const { errors, isSubmitting } = form.formState;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-md bg-brand text-sm font-bold text-white">BS</span>
          <div className="leading-tight">
            <p className="font-semibold">BikeSparePart Admin</p>
            <p className="text-xs text-muted-foreground">KBS MotoParts</p>
          </div>
        </div>
        <div className="rounded-lg border bg-card p-6 shadow-sm">
          <h1 className="text-lg font-semibold">Sign in</h1>
          <p className="mt-1 text-sm text-muted-foreground">Use your admin account. Customer accounts cannot sign in here.</p>
          <form className="mt-5 grid gap-4" onSubmit={form.handleSubmit(submit)} noValidate>
            <Field label="Email" htmlFor="email" error={errors.email?.message}>
              <Input id="email" type="email" autoComplete="username" autoFocus aria-invalid={Boolean(errors.email)} {...form.register('email')} />
            </Field>
            <Field label="Password" htmlFor="password" error={errors.password?.message}>
              <Input id="password" type="password" autoComplete="current-password" aria-invalid={Boolean(errors.password)} {...form.register('password')} />
            </Field>
            {error ? (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" size="lg" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="animate-spin" /> : <LockKeyhole />}
              Sign in
            </Button>
          </form>
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground">Accounts are created by a Super Admin. Repeated failed attempts lock the account for 15 minutes.</p>
      </div>
    </main>
  );
}
