'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, PackagePlus, Upload } from 'lucide-react';
import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { EmptyState, ErrorState, PageHeader, Section, StatCard } from '@/components/common/page';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatDate, formatDateTime, formatMoney, formatMoneyCompact, formatNumber } from '@/lib/format';
import type { DashboardSummary, SalesSeries } from '@/types/api';

const chartConfig = { orderValue: { label: 'Order value', color: 'var(--chart-1)' } } satisfies ChartConfig;

function SalesChart() {
  const sales = useQuery({ queryKey: ['dashboard', 'sales'], queryFn: () => api.get<SalesSeries>('dashboard/sales', { interval: 'day' }) });
  return (
    <Section
      title="Order value, last 30 days"
      description="Non-cancelled orders by day (IST). No payment gateway is connected, so this is order value, not collected revenue."
    >
      {sales.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : sales.error ? (
        <ErrorState error={sales.error} onRetry={() => void sales.refetch()} />
      ) : sales.data && sales.data.totals.orders === 0 ? (
        <EmptyState title="No orders in the last 30 days" description="The chart fills in as customers place orders in the mobile app." />
      ) : sales.data ? (
        <>
          <div className="mb-3 flex gap-6 text-sm">
            <span>
              <span className="text-muted-foreground">Orders </span>
              <span className="font-semibold tabular-nums">{formatNumber(sales.data.totals.orders)}</span>
            </span>
            <span>
              <span className="text-muted-foreground">Order value </span>
              <span className="font-semibold tabular-nums">{formatMoney(sales.data.totals.orderValue)}</span>
            </span>
            <span>
              <span className="text-muted-foreground">Coupon discounts </span>
              <span className="font-semibold tabular-nums">{formatMoney(sales.data.totals.discount)}</span>
            </span>
          </div>
          <ChartContainer config={chartConfig} className="h-64 w-full">
            <BarChart data={sales.data.series} margin={{ left: 0, right: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="period" tickLine={false} axisLine={false} tickFormatter={(v: string) => v.slice(5)} minTickGap={16} />
              <YAxis tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => formatMoneyCompact(v)} />
              <ChartTooltip content={<ChartTooltipContent formatter={(value) => formatMoney(Number(value))} />} />
              <Bar dataKey="orderValue" fill="var(--color-orderValue)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartContainer>
        </>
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

  if (!can('dashboard.read')) {
    return (
      <>
        <PageHeader title={`Welcome, ${admin.fullName}`} description={admin.roleLabel} />
        <EmptyState title="The dashboard is not part of your role" description="Use the navigation to open the areas you work in." />
      </>
    );
  }

  const data = summary.data;
  return (
    <>
      <PageHeader
        title="Dashboard"
        description={data ? `Updated ${formatDateTime(data.generatedAt)}` : 'Store overview'}
        actions={
          can('catalog.write') ? (
            <>
              <Button variant="outline" asChild>
                <Link href="/products/import">
                  <Upload /> Import products
                </Link>
              </Button>
              <Button asChild>
                <Link href="/products/new">
                  <PackagePlus /> Add product
                </Link>
              </Button>
            </>
          ) : null
        }
      />
      {summary.isLoading ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : summary.error ? (
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      ) : data ? (
        <div className="grid gap-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {data.catalog ? (
              <>
                <StatCard label="Products" value={formatNumber(data.catalog.totalProducts)} hint={`${formatNumber(data.catalog.activeProducts)} active · ${formatNumber(data.catalog.draftProducts)} draft`} />
                <StatCard label="Inactive products" value={formatNumber(data.catalog.inactiveProducts)} />
                <StatCard label="Low stock" value={formatNumber(data.catalog.lowStock)} tone={data.catalog.lowStock ? 'warning' : 'default'} hint="Active, at or below threshold" />
                <StatCard label="Out of stock" value={formatNumber(data.catalog.outOfStock)} tone={data.catalog.outOfStock ? 'danger' : 'default'} hint="Active, zero available" />
              </>
            ) : null}
            {data.orders ? (
              <>
                <StatCard label="Orders today" value={formatNumber(data.orders.todayOrders)} hint={`${formatNumber(data.orders.totalOrders)} all time`} />
                <StatCard label="Order value today" value={formatMoney(data.orders.todayOrderValue)} hint="Excludes cancelled orders" />
                <StatCard label="Awaiting confirmation" value={formatNumber(data.orders.byStatus.PLACED ?? 0)} tone={data.orders.byStatus.PLACED ? 'warning' : 'default'} />
                <StatCard label="Lifetime order value" value={formatMoney(data.orders.orderValue)} hint="Not collected revenue" />
              </>
            ) : null}
            {data.marketing ? (
              <>
                <StatCard label="Active coupons" value={formatNumber(data.marketing.activeCoupons)} />
                <StatCard label="Live campaigns" value={formatNumber(data.marketing.activeCampaigns)} />
              </>
            ) : null}
          </div>

          {data.orders && can('orders.read') ? <SalesChart /> : null}

          <div className="grid gap-6 xl:grid-cols-2">
            {data.orders ? (
              <Section title="Recent orders" actions={<Button variant="link" size="sm" asChild><Link href="/orders">View all</Link></Button>}>
                {data.orders.recentOrders.length === 0 ? (
                  <EmptyState title="No orders yet" />
                ) : (
                  <ul className="divide-y">
                    {data.orders.recentOrders.map((o) => (
                      <li key={o.id} className="flex items-center gap-3 py-2 text-sm">
                        <Link href={`/orders/${o.id}`} className="font-mono text-xs hover:underline">
                          {o.orderCode}
                        </Link>
                        <span className="min-w-0 flex-1 truncate">{o.customer}</span>
                        <StatusBadge status={o.status} />
                        <span className="w-24 text-right tabular-nums">{formatMoney(o.total)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            ) : null}

            {data.lowStockAlerts ? (
              <Section title="Low-stock alerts" description="Active products at or below their threshold" actions={can('inventory.read') ? <Button variant="link" size="sm" asChild><Link href="/inventory">Inventory</Link></Button> : null}>
                {data.lowStockAlerts.length === 0 ? (
                  <EmptyState title="Stock levels are healthy" />
                ) : (
                  <ul className="divide-y">
                    {data.lowStockAlerts.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
                        <AlertTriangle className={p.stock <= 0 ? 'size-4 text-brand' : 'size-4 text-amber-500'} />
                        <Link href={`/products/${p.id}`} className="min-w-0 flex-1 truncate hover:underline">
                          {p.name} <span className="font-mono text-xs text-muted-foreground">{p.partNumber}</span>
                        </Link>
                        <span className="tabular-nums">
                          {p.stock} / {p.lowStockThreshold}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            ) : null}

            {data.catalog ? (
              <Section title="Recently added products">
                {data.catalog.recentProducts.length === 0 ? (
                  <EmptyState title="No products yet" />
                ) : (
                  <ul className="divide-y">
                    {data.catalog.recentProducts.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
                        <Link href={`/products/${p.id}`} className="min-w-0 flex-1 truncate hover:underline">
                          {p.name}
                        </Link>
                        <span className="text-xs text-muted-foreground">{p.brand.name}</span>
                        <StatusBadge status={p.status} />
                        <span className="w-24 text-right text-xs text-muted-foreground">{formatDate(p.createdAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            ) : null}

            {data.marketing ? (
              <Section title="Ending in the next 14 days">
                {data.marketing.expiringCoupons.length + data.marketing.expiringPromotions.length === 0 ? (
                  <EmptyState title="Nothing ends soon" />
                ) : (
                  <ul className="divide-y">
                    {data.marketing.expiringCoupons.map((c) => (
                      <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
                        <StatusBadge status="coupon" label="Coupon" tone="info" />
                        <Link href={`/coupons/${c.id}`} className="flex-1 font-mono hover:underline">
                          {c.code}
                        </Link>
                        <span className="text-xs text-muted-foreground">{formatDate(c.endsAt)}</span>
                      </li>
                    ))}
                    {data.marketing.expiringPromotions.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
                        <StatusBadge status="promo" label="Promotion" tone="neutral" />
                        <Link href={`/promotions/${p.id}`} className="min-w-0 flex-1 truncate hover:underline">
                          {p.title}
                        </Link>
                        <span className="text-xs text-muted-foreground">{formatDate(p.endsAt)}</span>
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
