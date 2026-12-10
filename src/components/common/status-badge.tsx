import { cn } from '@/lib/utils';
import { humanize } from '@/lib/format';

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'muted';

const TONES: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-700 ring-amber-200',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200',
  info: 'bg-sky-50 text-sky-700 ring-sky-200',
  muted: 'bg-slate-50 text-slate-500 ring-slate-200',
};

const STATUS_TONE: Record<string, Tone> = {
  ACTIVE: 'success',
  active: 'success',
  in_stock: 'success',
  DELIVERED: 'success',
  PAID: 'success',
  APPLIED: 'success',
  CONFIRMED: 'info',
  SHIPPED: 'info',
  scheduled: 'info',
  PLACED: 'warning',
  PENDING: 'warning',
  DRAFT: 'neutral',
  draft: 'neutral',
  low_stock: 'warning',
  INACTIVE: 'muted',
  inactive: 'muted',
  disabled: 'muted',
  expired: 'muted',
  exhausted: 'warning',
  ARCHIVED: 'muted',
  archived: 'muted',
  CANCELLED: 'danger',
  FAILED: 'danger',
  REFUNDED: 'neutral',
  out_of_stock: 'danger',
};

export function StatusBadge({ status, label, tone, className }: { status: string; label?: string; tone?: Tone; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        TONES[tone ?? STATUS_TONE[status] ?? 'neutral'],
        className,
      )}
    >
      {label ?? humanize(status)}
    </span>
  );
}

/** Brand / model / category lifecycle: archived wins over inactive. */
export function RecordStatus({ isActive, archivedAt }: { isActive: boolean; archivedAt: string | null }) {
  if (archivedAt) return <StatusBadge status="archived" />;
  return <StatusBadge status={isActive ? 'active' : 'inactive'} />;
}
