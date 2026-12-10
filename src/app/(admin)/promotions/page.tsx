'use client';

import { useQuery } from '@tanstack/react-query';
import { ImageOff, Megaphone, Plus } from 'lucide-react';
import Link from 'next/link';
import { FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { CHANNEL_LABEL } from '@/components/marketing/promotion-form';
import { SCOPE_LABEL } from '@/components/marketing/scope-editor';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useListState } from '@/hooks/use-list-state';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatDateTime, humanize } from '@/lib/format';
import { describePromotion } from '@/lib/marketing';
import { PROMOTION_CHANNELS, PROMOTION_STATES, type Paginated, type Promotion } from '@/types/api';

function PromotionsTable() {
  const { can } = useSession();
  const list = useListState({ state: '', channel: '' });
  const query = useQuery({ queryKey: ['promotions', list.params], queryFn: () => api.get<Paginated<Promotion>>('promotions', list.params), placeholderData: (p) => p });
  const rows = query.data?.data ?? [];
  return (
    <>
      <PageHeader
        title="Offers & promotions"
        description="Campaigns and banners shown in the mobile app and on the website, ordered by priority."
        actions={
          can('marketing.write') ? (
            <Button asChild>
              <Link href="/promotions/new">
                <Plus /> New promotion
              </Link>
            </Button>
          ) : null
        }
      />
      <div className="rounded-lg border bg-card">
        <FilterBar>
          <SearchInput value={list.search} onChange={list.setSearch} placeholder="Search titles" />
          <SelectFilter value={list.filters.state} onChange={(v) => list.setFilter('state', v)} options={PROMOTION_STATES.map((s) => ({ value: s, label: humanize(s) }))} allLabel="All except archived" />
          <SelectFilter value={list.filters.channel} onChange={(v) => list.setFilter('channel', v)} options={PROMOTION_CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABEL[c] }))} allLabel="All channels" />
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">Banner</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Offer</TableHead>
              <TableHead>Applies to</TableHead>
              <TableHead>Channel</TableHead>
              <TableHead>Runs</TableHead>
              <TableHead className="text-right">Priority</TableHead>
              <TableHead>State</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
              columns={8}
              onRetry={() => void query.refetch()}
              empty={<EmptyState icon={Megaphone} title={list.isFiltered ? 'No promotions match' : 'No promotions yet'} />}
            />
            {rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <div className="flex h-10 w-16 items-center justify-center overflow-hidden rounded border bg-muted">
                    {p.bannerUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- storage URL
                      <img src={p.bannerUrl} alt="" className="size-full object-cover" />
                    ) : (
                      <ImageOff className="size-4 text-muted-foreground" />
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <Link href={`/promotions/${p.id}`} className="font-medium hover:underline">
                    {p.title}
                  </Link>
                </TableCell>
                <TableCell className="text-sm">{describePromotion(p)}</TableCell>
                <TableCell className="text-sm">{SCOPE_LABEL[p.scope]}</TableCell>
                <TableCell className="text-xs">{CHANNEL_LABEL[p.channel]}</TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  {formatDateTime(p.startsAt)}
                  <span className="block text-muted-foreground">to {formatDateTime(p.endsAt)}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{p.priority}</TableCell>
                <TableCell>
                  <StatusBadge status={p.state} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      </div>
    </>
  );
}

export default function PromotionsPage() {
  return (
    <RequirePermission permissions={['marketing.read']}>
      <PromotionsTable />
    </RequirePermission>
  );
}
