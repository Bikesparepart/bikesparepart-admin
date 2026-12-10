'use client';

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, PackageCheck, Truck, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DetailList, ErrorState, PageHeader, RequirePermission, Section } from '@/components/common/page';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAction } from '@/hooks/use-action';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatDateTime, formatMoney, humanize } from '@/lib/format';
import type { OrderDetail, OrderStatus } from '@/types/api';

const ACTION: Record<OrderStatus, { label: string; icon: typeof Truck; description: string } | undefined> = {
  CONFIRMED: { label: 'Confirm order', icon: CheckCircle2, description: 'Confirms stock and pricing with the customer. The order moves to Confirmed.' },
  SHIPPED: { label: 'Mark shipped', icon: Truck, description: 'The parcel has left the warehouse.' },
  DELIVERED: { label: 'Mark delivered', icon: PackageCheck, description: 'The customer has received the order. This is final.' },
  CANCELLED: { label: 'Cancel order', icon: XCircle, description: 'Stock is returned and any coupon redemption is released. A reason is required and is shown to the customer.' },
  PLACED: undefined,
};

function OrderDetailView() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSession();
  const query = useQuery({ queryKey: ['orders', id], queryFn: () => api.get<OrderDetail>(`orders/${id}`) });
  const [target, setTarget] = useState<OrderStatus | null>(null);
  const change = useAction((v: { status: OrderStatus; note: string }) => api.post<OrderDetail>(`orders/${id}/status`, { status: v.status, note: v.note || undefined }), {
    success: (_r, v) => `Order ${humanize(v.status).toLowerCase()}`,
    invalidate: [['orders'], ['dashboard'], ['inventory'], ['coupons']],
  });

  if (query.isLoading) return <Skeleton className="h-96 w-full" />;
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const o = query.data;
  const canWrite = can('orders.write');
  const action = target ? ACTION[target] : undefined;

  return (
    <>
      <PageHeader
        title={`Order ${o.orderCode}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={o.status} /> Payment <StatusBadge status={o.paymentStatus} /> {humanize(o.paymentMethod)} · placed {formatDateTime(o.createdAt)}
          </span>
        }
        actions={
          canWrite
            ? o.allowedTransitions.map((s) => {
                const a = ACTION[s];
                if (!a) return null;
                return (
                  <Button key={s} variant={s === 'CANCELLED' ? 'destructive' : 'default'} onClick={() => setTarget(s)}>
                    <a.icon /> {a.label}
                  </Button>
                );
              })
            : null
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <Section title={`Items (${o.itemCount})`}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Part</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Unit price</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {o.items.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>
                      {can('catalog.read') ? (
                        <Link href={`/products/${i.partId}`} className="font-medium hover:underline">
                          {i.part.name}
                        </Link>
                      ) : (
                        <span className="font-medium">{i.part.name}</span>
                      )}
                      <span className="block text-xs text-muted-foreground">
                        <span className="font-mono">{i.part.partNumber}</span> · {i.part.brandName} · {i.part.qualityGrade === 'OEM' ? 'OEM' : 'Aftermarket'}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{i.quantity}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(i.unitPrice)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(i.totalPrice)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <dl className="mt-4 ml-auto grid max-w-xs gap-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="tabular-nums">{formatMoney(o.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Discount{o.promoCode ? ` (${o.promoCode})` : ''}</dt>
                <dd className="tabular-nums">−{formatMoney(o.discount)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Shipping ({humanize(o.deliverySpeed)})</dt>
                <dd className="tabular-nums">{formatMoney(o.shipping)}</dd>
              </div>
              <div className="flex justify-between border-t pt-1 font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatMoney(o.total)}</dd>
              </div>
            </dl>
          </Section>
          <Section title="Timeline">
            <ol className="grid gap-3">
              {o.timeline.map((e) => (
                <li key={e.id} className="flex gap-3 text-sm">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-slate-400" />
                  <div>
                    <p>
                      {e.fromStatus ? `${humanize(e.fromStatus)} → ` : ''}
                      <strong>{humanize(e.toStatus)}</strong> <span className="text-muted-foreground">by {e.by}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(e.createdAt)}</p>
                    {e.note ? <p className="mt-0.5 text-sm">{e.note}</p> : null}
                  </div>
                </li>
              ))}
              {o.timeline.length === 0 ? <li className="text-sm text-muted-foreground">No status history recorded.</li> : null}
            </ol>
          </Section>
        </div>
        <div className="grid content-start gap-6">
          <Section title="Customer">
            <DetailList
              items={[
                {
                  label: 'Name',
                  value: can('customers.read') ? (
                    <Link href={`/customers/${o.customer.id}`} className="hover:underline">
                      {o.customer.fullName}
                    </Link>
                  ) : (
                    o.customer.fullName
                  ),
                },
                { label: 'Mobile', value: o.customer.mobileNumber },
                { label: 'Workshop', value: o.customer.workshopName ?? '—' },
              ]}
            />
          </Section>
          <Section title="Delivery address">
            <address className="text-sm not-italic">
              {o.address.fullName}
              <br />
              {o.address.line1}
              {o.address.line2 ? (
                <>
                  <br />
                  {o.address.line2}
                </>
              ) : null}
              <br />
              {o.address.city}, {o.address.state} {o.address.pincode}
              <br />
              {o.address.mobileNumber}
            </address>
            <p className="mt-2 text-xs text-muted-foreground">
              {humanize(o.deliverySpeed)}: {o.deliveryEstimate.minDays}–{o.deliveryEstimate.maxDays} days (estimate)
            </p>
          </Section>
          <Section title="Payment">
            <DetailList
              items={[
                { label: 'Method', value: humanize(o.paymentMethod) },
                { label: 'Status', value: <StatusBadge status={o.paymentStatus} /> },
              ]}
            />
            <p className="mt-3 text-xs text-muted-foreground">{o.paymentNote}</p>
            <p className="mt-2 text-xs text-muted-foreground">Payment status changes only through verified payment-gateway events. It cannot be edited here.</p>
          </Section>
          {o.coupon ? (
            <Section title="Coupon">
              {can('marketing.read') ? (
                <Link href={`/coupons/${o.coupon.id}`} className="font-mono hover:underline">
                  {o.coupon.code}
                </Link>
              ) : (
                <span className="font-mono">{o.coupon.code}</span>
              )}
              <p className="text-xs text-muted-foreground">{o.coupon.campaignName}</p>
            </Section>
          ) : null}
          {o.cancelledAt ? (
            <Section title="Cancellation">
              <p className="text-sm">{o.cancellationReason}</p>
              <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(o.cancelledAt)}</p>
            </Section>
          ) : null}
        </div>
      </div>
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title={action ? `${action.label}?` : ''}
        description={action?.description}
        confirmLabel={action?.label ?? 'Confirm'}
        destructive={target === 'CANCELLED'}
        reason={target === 'CANCELLED' ? { label: 'Cancellation reason', required: true, placeholder: 'e.g. Part out of stock with supplier' } : { label: 'Note (optional)' }}
        onConfirm={(note) => change.mutateAsync({ status: target!, note })}
      />
    </>
  );
}

export default function OrderDetailPage() {
  return (
    <RequirePermission permissions={['orders.read']}>
      <OrderDetailView />
    </RequirePermission>
  );
}
