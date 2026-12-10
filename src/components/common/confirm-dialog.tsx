'use client';

import { Loader2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

/**
 * Confirmation for destructive or high-impact actions. The dialog stays open
 * while the action runs and closes only when it succeeds.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  reason,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  /** Ask for a reason (e.g. cancellation). `required` blocks confirming without one. */
  reason?: { label: string; required?: boolean; placeholder?: string; maxLength?: number };
  onConfirm: (reason: string) => Promise<unknown> | void;
}) {
  const [pending, setPending] = useState(false);
  const [text, setText] = useState('');
  const blocked = Boolean(reason?.required && text.trim().length < 3);

  async function confirm() {
    setPending(true);
    try {
      await onConfirm(text.trim());
      setText('');
      onOpenChange(false);
    } catch {
      // The caller reports the error; keep the dialog open so the admin can retry.
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) {
          if (!next) setText('');
          onOpenChange(next);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        {reason ? (
          <div className="grid gap-1.5">
            <Label htmlFor="confirm-reason">
              {reason.label}
              {reason.required ? <span className="text-brand"> *</span> : null}
            </Label>
            <Textarea id="confirm-reason" value={text} onChange={(e) => setText(e.target.value)} placeholder={reason.placeholder} maxLength={reason.maxLength ?? 300} rows={3} />
          </div>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button variant={destructive ? 'destructive' : 'default'} onClick={confirm} disabled={pending || blocked}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Convenience state holder: `const confirm = useConfirm<Brand>()` → confirm.ask(brand). */
export function useConfirm<T>() {
  const [target, setTarget] = useState<T | null>(null);
  return {
    target,
    open: target !== null,
    ask: (value: T) => setTarget(value),
    onOpenChange: (open: boolean) => {
      if (!open) setTarget(null);
    },
  };
}
