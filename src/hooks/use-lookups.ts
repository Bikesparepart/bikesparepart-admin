'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { BikeModel, Brand, Category, Paginated } from '@/types/api';

/** Reference lists for filters and pickers. Brands/models are capped at the API max (200). */
export function useBrands(status: 'active' | 'all' = 'all') {
  return useQuery({
    queryKey: ['lookup', 'brands', status],
    queryFn: () => api.get<Paginated<Brand>>('brands', { limit: 200, status: status === 'all' ? undefined : status }),
    select: (result) => result.data,
    staleTime: 5 * 60_000,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ['lookup', 'categories'],
    queryFn: () => api.get<Category[]>('categories'),
    staleTime: 5 * 60_000,
  });
}

export function useModels(brandId?: string) {
  return useQuery({
    queryKey: ['lookup', 'models', brandId ?? 'all'],
    queryFn: () => api.get<Paginated<BikeModel>>('models', { limit: 200, brandId }),
    select: (result) => result.data,
    staleTime: 5 * 60_000,
  });
}

/** Categories sorted as a tree with an indented label, for selects. */
export function categoryOptions(categories: Category[] | undefined, filter?: (c: Category) => boolean) {
  if (!categories) return [];
  const children = new Map<string | null, Category[]>();
  for (const c of categories) {
    const list = children.get(c.parentId) ?? [];
    list.push(c);
    children.set(c.parentId, list);
  }
  const out: { value: string; label: string; category: Category; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    const list = (children.get(parentId) ?? []).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    for (const c of list) {
      if (!filter || filter(c)) out.push({ value: c.id, label: `${'— '.repeat(depth)}${c.name}`, category: c, depth });
      walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  // Orphans (parent archived or missing) still need to be selectable.
  const seen = new Set(out.map((o) => o.value));
  for (const c of categories) if (!seen.has(c.id) && (!filter || filter(c))) out.push({ value: c.id, label: c.name, category: c, depth: 0 });
  return out;
}
