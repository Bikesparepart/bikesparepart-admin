'use client';

import { useQuery } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { SearchInput } from '@/components/common/filters';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import type { Paginated, ProductListItem } from '@/types/api';

export interface PickedProduct {
  id: string;
  name: string;
  partNumber: string;
}

/** Search-and-add list of products. Shows the picked products as removable chips. */
export function ProductPicker({ value, onChange, max = 500 }: { value: PickedProduct[]; onChange: (value: PickedProduct[]) => void; max?: number }) {
  const [search, setSearch] = useState('');
  const results = useQuery({
    queryKey: ['product-picker', search],
    queryFn: () => api.get<Paginated<ProductListItem>>('products', { search, limit: 10, status: undefined }),
    enabled: search.length >= 2,
  });
  const picked = new Set(value.map((p) => p.id));

  return (
    <div className="grid gap-2">
      <SearchInput value={search} onChange={setSearch} placeholder="Search products by name or part number" className="sm:w-full" />
      {search.length >= 2 ? (
        <ul className="max-h-52 overflow-y-auto rounded-md border">
          {results.isLoading ? <li className="p-2 text-sm text-muted-foreground">Searching…</li> : null}
          {results.data?.data.length === 0 ? <li className="p-2 text-sm text-muted-foreground">No products found.</li> : null}
          {results.data?.data.map((p) => (
            <li key={p.id} className="flex items-center gap-2 border-b px-2 py-1.5 text-sm last:border-0">
              <span className="font-mono text-xs">{p.partNumber}</span>
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <Button
                type="button"
                size="xs"
                variant={picked.has(p.id) ? 'secondary' : 'outline'}
                disabled={picked.has(p.id) || value.length >= max}
                onClick={() => onChange([...value, { id: p.id, name: p.name, partNumber: p.partNumber }])}
              >
                {picked.has(p.id) ? 'Added' : <><Plus /> Add</>}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {value.length ? (
        <div className="flex flex-wrap gap-1.5">
          {value.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1 rounded-md border bg-muted/50 py-0.5 pr-0.5 pl-2 text-xs">
              <span className="font-mono">{p.partNumber}</span>
              <span className="max-w-40 truncate text-muted-foreground">{p.name}</span>
              <button type="button" className="rounded p-0.5 hover:bg-muted" onClick={() => onChange(value.filter((v) => v.id !== p.id))} aria-label={`Remove ${p.name}`}>
                <X className="size-3" />
              </button>
            </span>
          ))}
          <Button type="button" variant="link" size="xs" onClick={() => onChange([])}>
            Clear all
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No products selected.</p>
      )}
    </div>
  );
}
