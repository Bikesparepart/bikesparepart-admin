'use client';

import { useState } from 'react';
import { Field, SearchInput } from '@/components/common/filters';
import { ProductPicker, type PickedProduct } from '@/components/common/product-picker';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { categoryOptions, useBrands, useCategories, useModels } from '@/hooks/use-lookups';
import type { DiscountScope, ScopeTargetNames } from '@/types/api';

export interface ScopeValue {
  scope: DiscountScope;
  products: PickedProduct[];
  categoryIds: string[];
  brandIds: string[];
  modelIds: string[];
}

export const SCOPE_LABEL: Record<DiscountScope, string> = {
  ALL: 'Whole catalogue',
  PRODUCTS: 'Specific products',
  CATEGORIES: 'Categories',
  BRANDS: 'Bike brands',
  VEHICLES: 'Bike models',
};

export function scopeFromDetail(scope: DiscountScope, ids: { categoryIds: string[]; brandIds: string[]; modelIds: string[] }, targets: ScopeTargetNames): ScopeValue {
  return { scope, products: targets.products, categoryIds: ids.categoryIds, brandIds: ids.brandIds, modelIds: ids.modelIds };
}

/** API body fields for a scope; only the list for the chosen scope is sent. */
export function scopeBody(v: ScopeValue) {
  return {
    scope: v.scope,
    productIds: v.scope === 'PRODUCTS' ? v.products.map((p) => p.id) : [],
    categoryIds: v.scope === 'CATEGORIES' ? v.categoryIds : [],
    brandIds: v.scope === 'BRANDS' ? v.brandIds : [],
    modelIds: v.scope === 'VEHICLES' ? v.modelIds : [],
  };
}

export function scopeProblem(v: ScopeValue): string | null {
  const count = { ALL: 1, PRODUCTS: v.products.length, CATEGORIES: v.categoryIds.length, BRANDS: v.brandIds.length, VEHICLES: v.modelIds.length }[v.scope];
  return count === 0 ? `Select at least one item for "${SCOPE_LABEL[v.scope]}"` : null;
}

function CheckList({ items, value, onChange, max }: { items: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; max: number }) {
  const [search, setSearch] = useState('');
  const chosen = new Set(value);
  const visible = items.filter((i) => !search || i.label.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="grid gap-2">
      <SearchInput value={search} onChange={setSearch} placeholder="Filter" className="sm:w-full" />
      <ul className="max-h-56 overflow-y-auto rounded-md border p-1">
        {visible.map((i) => (
          <li key={i.value}>
            <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted">
              <Checkbox
                checked={chosen.has(i.value)}
                disabled={!chosen.has(i.value) && value.length >= max}
                onCheckedChange={() => onChange(chosen.has(i.value) ? value.filter((x) => x !== i.value) : [...value, i.value])}
              />
              {i.label}
            </label>
          </li>
        ))}
        {visible.length === 0 ? <li className="p-2 text-sm text-muted-foreground">Nothing found.</li> : null}
      </ul>
      <p className="text-xs text-muted-foreground">{value.length} selected</p>
    </div>
  );
}

export function ScopeEditor({ value, onChange }: { value: ScopeValue; onChange: (v: ScopeValue) => void }) {
  const brands = useBrands();
  const categories = useCategories();
  const models = useModels();
  return (
    <div className="grid gap-3">
      <Field label="Applies to">
        <Select value={value.scope} onValueChange={(scope) => onChange({ ...value, scope: scope as DiscountScope })}>
          <SelectTrigger className="w-full sm:w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(SCOPE_LABEL) as DiscountScope[]).map((s) => (
              <SelectItem key={s} value={s}>
                {SCOPE_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {value.scope === 'PRODUCTS' ? <ProductPicker value={value.products} onChange={(products) => onChange({ ...value, products })} max={500} /> : null}
      {value.scope === 'CATEGORIES' ? (
        <CheckList items={categoryOptions(categories.data, (c) => !c.archivedAt)} value={value.categoryIds} onChange={(categoryIds) => onChange({ ...value, categoryIds })} max={200} />
      ) : null}
      {value.scope === 'BRANDS' ? (
        <CheckList items={(brands.data ?? []).filter((b) => !b.archivedAt).map((b) => ({ value: b.id, label: b.name }))} value={value.brandIds} onChange={(brandIds) => onChange({ ...value, brandIds })} max={50} />
      ) : null}
      {value.scope === 'VEHICLES' ? (
        <CheckList
          items={(models.data ?? []).filter((m) => !m.archivedAt).map((m) => ({ value: m.id, label: `${m.brand.name} ${m.name} (${m.years})` }))}
          value={value.modelIds}
          onChange={(modelIds) => onChange({ ...value, modelIds })}
          max={200}
        />
      ) : null}
      {value.scope === 'VEHICLES' ? <p className="text-xs text-muted-foreground">Applies to products with a fitment record for any selected bike.</p> : null}
    </div>
  );
}
