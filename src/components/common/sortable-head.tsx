'use client';

import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { TableHead } from '@/components/ui/table';
import { cn } from '@/lib/utils';

export function SortableHead({
  field,
  sort,
  onSort,
  children,
  className,
}: {
  field: string;
  sort: { by: string; order: 'asc' | 'desc' } | null;
  onSort: (field: string) => void;
  children: ReactNode;
  className?: string;
}) {
  const active = sort?.by === field;
  const Icon = !active ? ArrowUpDown : sort.order === 'asc' ? ArrowUp : ArrowDown;
  return (
    <TableHead className={className} aria-sort={active ? (sort.order === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(field)} className={cn('inline-flex items-center gap-1 hover:text-foreground', active && 'text-foreground')}>
        {children}
        <Icon className="size-3.5 opacity-60" />
      </button>
    </TableHead>
  );
}
