'use client';

import { useQuery } from '@tanstack/react-query';
import { BookOpen, FileUp } from 'lucide-react';
import Link from 'next/link';
import { FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useListState } from '@/hooks/use-list-state';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatDateTime, formatNumber } from '@/lib/format';
import type { CatalogueSummary, Paginated } from '@/types/api';

function CatalogueList() {
  const { can } = useSession();
  const list = useListState({ status: '' });
  const query = useQuery({ queryKey: ['catalogues', list.params], queryFn: () => api.get<Paginated<CatalogueSummary>>('catalogues', list.params) });
  const rows = query.data?.data ?? [];
  return (
    <>
      <PageHeader
        title="Parts catalogues"
        description="Manufacturer spare-parts catalogues imported from PDF: exploded-view plates with their parts, shown to customers on the website and app once published."
        actions={
          can('catalog.write') ? (
            <Button asChild>
              <Link href="/catalogues/import">
                <FileUp /> Import catalogue PDF
              </Link>
            </Button>
          ) : null
        }
      />
      <div className="rounded-lg border bg-card">
        <FilterBar>
          <SearchInput value={list.search} onChange={list.setSearch} placeholder="Search title, model or document no." />
          <SelectFilter
            value={list.filters.status}
            onChange={(v) => list.setFilter('status', v)}
            options={[
              { value: 'DRAFT', label: 'Draft' },
              { value: 'PUBLISHED', label: 'Published' },
              { value: 'ARCHIVED', label: 'Archived' },
            ]}
            allLabel="All statuses"
          />
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Catalogue</TableHead>
              <TableHead>Bike model</TableHead>
              <TableHead>Document</TableHead>
              <TableHead className="text-right">Plates</TableHead>
              <TableHead className="text-right">Rows</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
              columns={7}
              onRetry={() => void query.refetch()}
              empty={
                <EmptyState
                  icon={BookOpen}
                  title={list.isFiltered ? 'No catalogues match' : 'No catalogues yet'}
                  description={list.isFiltered ? undefined : 'Import a manufacturer parts catalogue PDF to build exploded-view plates for a bike model.'}
                />
              }
            />
            {rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-medium">
                  <Link href={`/catalogues/${c.id}`} className="hover:underline">
                    {c.title}
                  </Link>
                  <p className="max-w-72 truncate text-xs text-muted-foreground">{c.fileName}</p>
                </TableCell>
                <TableCell>
                  {c.model.brand.name} {c.model.name}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">{[c.docNo, c.revision].filter(Boolean).join(' · ') || '—'}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(c.plateCount)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(c.itemCount)}</TableCell>
                <TableCell>
                  <StatusBadge status={c.status} tone={c.status === 'PUBLISHED' ? 'success' : c.status === 'DRAFT' ? 'warning' : 'muted'} />
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap text-muted-foreground">{formatDateTime(c.updatedAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Pagination meta={query.data?.meta} onPageChange={list.setPage} onLimitChange={list.setLimit} />
      </div>
    </>
  );
}

export default function CataloguesPage() {
  return (
    <RequirePermission permissions={['catalog.read']}>
      <CatalogueList />
    </RequirePermission>
  );
}
