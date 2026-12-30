'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, PackagePlus } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Bar, BarChart, XAxis } from 'recharts';
import { EmptyState, ErrorState, PageHeader, Section } from '@/components/common/page';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatMoney, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DashboardSummary, SalesSeries } from '@/types/api';

const LIST_SIZE = 5;
const chartConfig = { orderValue: { label: 'Sales', color: 'var(--chart-1)' } } satisfies ChartConfig;

function greeting(date = new Date()): string {
  const hour = date.getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

/** A number that opens the list behind it. Turns amber or red only when it needs action. */
function Metric({ label, value, hint, href, tone }: { label: string; value: ReactNode; hint?: ReactNode; href: string; tone?: 'warning' | 'danger' }) {
  return (
    <Link href={href} className="group rounded-lg border bg-card p-4 transition-colors hover:border-slate-300 hover:bg-slate-50">
      <p className="flex items-center justify-between text-sm text-muted-foreground">
        {label}
        <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
      </p>
      <p className={cn('mt-1 text-3xl font-semibold tabular-nums', tone === 'warning' && 'text-amber-600', tone === 'danger' && 'text-brand')}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </Link>
  );
}

function ViewAll({ href }: { href: string }) {
  return (
    <Button variant="link" size="sm" className="h-auto p-0" asChild>
      <Link href={href}>View all</Link>
    </Button>
  );
}

function SalesChart() {
  const sales = useQuery({ queryKey: ['dashboard', 'sales'], queryFn: () => api.get<SalesSeries>('dashboard/sales', { interval: 'day' }) });
  const totals = sales.data?.totals;
  return (
    <Section
      title="Sales, last 30 days"
      description={totals ? `${formatMoney(totals.orderValue)} from ${formatNumber(totals.orders)} orders · cancelled orders excluded` : undefined}
    >
      {sales.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : sales.error ? (
        <ErrorState error={sales.error} onRetry={() => void sales.refetch()} />
      ) : totals?.orders === 0 ? (
        <EmptyState title="No orders in the last 30 days" />
      ) : sales.data ? (
        <ChartContainer config={chartConfig} className="h-48 w-full">
          <BarChart data={sales.data.series} margin={{ left: 0, right: 0 }}>
            <XAxis dataKey="period" tickLine={false} axisLine={false} tickFormatter={(v: string) => v.slice(5)} minTickGap={24} />
            <ChartTooltip content={<ChartTooltipContent formatter={(value) => formatMoney(Number(value))} />} />
            <Bar dataKey="orderValue" fill="var(--color-orderValue)" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ChartContainer>
      ) : null}
    </Section>
  );
}

export default function DashboardPage() {
  const { admin, can } = useSession();
  const summary = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => api.get<DashboardSummary>('dashboard'),
    enabled: can('dashboard.read'),
  });
  const firstName = admin.fullName.split(' ')[0];
  const header = (
    <PageHeader
      title={`${greeting()}, ${firstName}`}
      description="Here's how the store is doing today."
      actions={
        can('catalog.write') ? (
          <Button asChild>
            <Link href="/products/new">
              <PackagePlus /> Add product
            </Link>
          </Button>
        ) : null
      }
    />
  );

  if (!can('dashboard.read')) {
    return (
      <>
        {header}
        <EmptyState title="The dashboard is not part of your role" description="Use the menu to open the areas you work in." />
      </>
    );
  }

  const data = summary.data;
  const toConfirm = data?.orders?.byStatus.PLACED ?? 0;
  const lowStockList = (data?.lowStockAlerts ?? []).slice(0, LIST_SIZE);

  return (
    <>
      {header}
      {summary.isLoading ? (
        <div className="grid gap-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      ) : summary.error ? (
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      ) : data ? (
        <div className="grid gap-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {data.orders ? (
              <>
                <Metric label="Orders today" value={formatNumber(data.orders.todayOrders)} hint={`${formatMoney(data.orders.todayOrderValue)} in sales`} href="/orders" />
                <Metric
                  label="To confirm"
                  value={formatNumber(toConfirm)}
                  hint={toConfirm ? 'New orders waiting for you' : 'All caught up'}
                  href="/orders?status=PLACED"
                  tone={toConfirm ? 'warning' : undefined}
                />
              </>
            ) : null}
            {data.catalog && can('inventory.read') ? (
              <>
                <Metric
                  label="Low stock"
                  value={formatNumber(data.catalog.lowStock)}
                  hint="Running low, reorder soon"
                  href="/inventory?stock=low"
                  tone={data.catalog.lowStock ? 'warning' : undefined}
                />
                <Metric
                  label="Out of stock"
                  value={formatNumber(data.catalog.outOfStock)}
                  hint="Customers can't buy these"
                  href="/inventory?stock=out"
                  tone={data.catalog.outOfStock ? 'danger' : undefined}
                />
              </>
            ) : null}
          </div>

          {data.orders && can('orders.read') ? <SalesChart /> : null}

          <div className="grid gap-6 xl:grid-cols-2">
            {data.orders ? (
              <Section title="Latest orders" actions={can('orders.read') ? <ViewAll href="/orders" /> : null}>
                {data.orders.recentOrders.length === 0 ? (
                  <EmptyState title="No orders yet" />
                ) : (
                  <ul className="-my-2 divide-y">
                    {data.orders.recentOrders.slice(0, LIST_SIZE).map((o) => (
                      <li key={o.id}>
                        <Link href={`/orders/${o.id}`} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 text-sm hover:bg-slate-50">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{o.customer}</span>
                            <span className="block font-mono text-xs text-muted-foreground">{o.orderCode}</span>
                          </span>
                          <StatusBadge status={o.status} />
                          <span className="w-20 text-right tabular-nums">{formatMoney(o.total)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            ) : null}

            {data.lowStockAlerts ? (
              <Section title="Running low" actions={can('inventory.read') ? <ViewAll href="/inventory?stock=low" /> : null}>
                {lowStockList.length === 0 ? (
                  <EmptyState title="Stock levels are healthy" />
                ) : (
                  <ul className="-my-2 divide-y">
                    {lowStockList.map((p) => (
                      <li key={p.id}>
                        <Link href={`/products/${p.id}`} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 text-sm hover:bg-slate-50">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{p.name}</span>
                            <span className="block font-mono text-xs text-muted-foreground">{p.partNumber}</span>
                          </span>
                          <span className={cn('text-right tabular-nums', p.stock <= 0 ? 'text-brand' : 'text-amber-600')}>
                            {p.stock <= 0 ? 'Out of stock' : `${p.stock} left`}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
