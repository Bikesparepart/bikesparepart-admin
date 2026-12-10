'use client';

import { useQuery } from '@tanstack/react-query';
import { Download, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { SelectFilter } from '@/components/common/filters';
import { EmptyState, ErrorState, PageHeader, RequirePermission, Section, StatCard } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { formatMoney, formatMoneyCompact, formatNumber, fromDateInput } from '@/lib/format';
import { downloadCsv } from '@/lib/spreadsheet';
import type { CouponReport, ProductReport, SalesSeries } from '@/types/api';

const chartConfig = { orderValue: { label: 'Order value', color: 'var(--chart-1)' } } satisfies ChartConfig;

function isoDay(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function SalesReport({ from, to }: { from: string; to: string }) {
  const [interval, setGroupBy] = useState<'day' | 'month'>('day');
  const params = { from: fromDateInput(from), to: fromDateInput(to, true), interval };
  const query = useQuery({ queryKey: ['reports', 'sales', params], queryFn: () => api.get<SalesSeries>('reports/sales', params) });
  const data = query.data;
  if (query.isLoading) return <Skeleton className="h-80 w-full" />;
  if (query.error || !data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Orders" value={formatNumber(data.totals.orders)} hint="Cancelled orders excluded" />
        <StatCard label="Order value" value={formatMoney(data.totals.orderValue)} hint="Incl. GST and shipping; not collected revenue" />
        <StatCard label="Coupon discounts" value={formatMoney(data.totals.discount)} />
      </div>
      <Section
        title="Order value"
        description={`Grouped by ${data.interval} in ${data.timezone}`}
        actions={
          <div className="flex gap-2">
            <SelectFilter value={interval} onChange={(v) => setGroupBy((v || 'day') as 'day' | 'month')} options={[{ value: 'day', label: 'Daily' }, { value: 'month', label: 'Monthly' }]} className="sm:w-32" />
            <Button size="sm" variant="outline" onClick={() => downloadCsv(`sales-${from}-to-${to}.csv`, data.series)}>
              <Download /> CSV
            </Button>
          </div>
        }
      >
        {data.totals.orders === 0 ? (
          <EmptyState icon={TrendingUp} title="No orders in this period" />
        ) : (
          <ChartContainer config={chartConfig} className="h-72 w-full">
            <BarChart data={data.series}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="period" tickLine={false} axisLine={false} minTickGap={16} />
              <YAxis tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => formatMoneyCompact(v)} />
              <ChartTooltip content={<ChartTooltipContent formatter={(value) => formatMoney(Number(value))} />} />
              <Bar dataKey="orderValue" fill="var(--color-orderValue)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartContainer>
        )}
      </Section>
    </div>
  );
}

function ProductsReport({ from, to }: { from: string; to: string }) {
  const params = { from: fromDateInput(from), to: fromDateInput(to, true), limit: 100 };
  const query = useQuery({ queryKey: ['reports', 'products', params], queryFn: () => api.get<ProductReport>('reports/products', params) });
  if (query.isLoading) return <Skeleton className="h-80 w-full" />;
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const rows = query.data.rows;
  return (
    <Section
      title="Best-selling products"
      description="Top 100 by order value; cancelled orders excluded."
      actions={
        <Button size="sm" variant="outline" disabled={!rows.length} onClick={() => downloadCsv(`top-products-${from}-to-${to}.csv`, rows)}>
          <Download /> CSV
        </Button>
      }
    >
      {rows.length === 0 ? (
        <EmptyState title="No sales in this period" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>#</TableHead>
              <TableHead>Product</TableHead>
              <TableHead>Brand · Category</TableHead>
              <TableHead className="text-right">Orders</TableHead>
              <TableHead className="text-right">Units</TableHead>
              <TableHead className="text-right">Order value</TableHead>
              <TableHead className="text-right">Stock now</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={r.partId}>
                <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
                <TableCell>
                  <span className="font-medium">{r.name}</span>
                  <span className="block font-mono text-xs text-muted-foreground">{r.partNumber}</span>
                </TableCell>
                <TableCell className="text-xs">
                  {r.brand}
                  <span className="block text-muted-foreground">{r.category}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(r.orders)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(r.units)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(r.orderValue)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(r.currentStock)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}

function CouponsReport({ from, to }: { from: string; to: string }) {
  const params = { from: fromDateInput(from), to: fromDateInput(to, true), limit: 100 };
  const query = useQuery({ queryKey: ['reports', 'coupons', params], queryFn: () => api.get<CouponReport>('reports/coupons', params) });
  if (query.isLoading) return <Skeleton className="h-80 w-full" />;
  if (query.error || !query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const rows = query.data.rows;
  return (
    <Section
      title="Coupon performance"
      description="Live redemptions in the period (released redemptions of cancelled orders excluded)."
      actions={
        <Button size="sm" variant="outline" disabled={!rows.length} onClick={() => downloadCsv(`coupons-${from}-to-${to}.csv`, rows)}>
          <Download /> CSV
        </Button>
      }
    >
      {rows.length === 0 ? (
        <EmptyState title="No coupons redeemed in this period" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Campaign</TableHead>
              <TableHead className="text-right">Redemptions</TableHead>
              <TableHead className="text-right">Discount given</TableHead>
              <TableHead className="text-right">Order value</TableHead>
              <TableHead className="text-right">Lifetime used</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.couponId}>
                <TableCell className="font-mono">{r.code}</TableCell>
                <TableCell>{r.campaignName}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(r.redemptions)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(r.totalDiscount)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(r.orderValue)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(r.lifetimeRedemptions)}
                  {r.usageLimit ? ` / ${formatNumber(r.usageLimit)}` : ''}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}

function ReportsView() {
  const [from, setFrom] = useState(() => isoDay(-29));
  const [to, setTo] = useState(() => isoDay(0));
  const invalid = !from || !to || from > to;
  return (
    <>
      <PageHeader
        title="Reports"
        description="Figures come straight from orders in the database. No payment gateway is connected, so values are order value, not settled revenue."
        actions={
          <div className="flex items-center gap-2 text-sm">
            <Input type="date" aria-label="From" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="w-40" />
            <span>to</span>
            <Input type="date" aria-label="To" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </div>
        }
      />
      {invalid ? (
        <EmptyState title="Choose a valid date range" />
      ) : (
        <Tabs defaultValue="sales">
          <TabsList className="mb-4">
            <TabsTrigger value="sales">Sales</TabsTrigger>
            <TabsTrigger value="products">Products</TabsTrigger>
            <TabsTrigger value="coupons">Coupons</TabsTrigger>
          </TabsList>
          <TabsContent value="sales">
            <SalesReport from={from} to={to} />
          </TabsContent>
          <TabsContent value="products">
            <ProductsReport from={from} to={to} />
          </TabsContent>
          <TabsContent value="coupons">
            <CouponsReport from={from} to={to} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

export default function ReportsPage() {
  return (
    <RequirePermission permissions={['reports.read']}>
      <ReportsView />
    </RequirePermission>
  );
}
