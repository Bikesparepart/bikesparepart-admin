'use client';

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { SelectFilter } from '@/components/common/filters';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useBrands, useModels } from '@/hooks/use-lookups';
import { cn } from '@/lib/utils';
import type { BikeModel } from '@/types/api';

export interface FitmentTarget {
  model: Pick<BikeModel, 'id' | 'name' | 'variants' | 'generations' | 'yearFrom' | 'yearTo' | 'years'> & { brandName: string };
  variantTags: string[];
  generations: string[];
  yearFrom: string;
  yearTo: string;
  notes: string;
}

export function targetBody(t: FitmentTarget) {
  return {
    modelId: t.model.id,
    variantTags: t.variantTags,
    generations: t.generations,
    yearFrom: t.yearFrom ? Number(t.yearFrom) : null,
    yearTo: t.yearTo ? Number(t.yearTo) : null,
    notes: t.notes.trim() || null,
  };
}

/** Client-side mirror of the API's fitmentProblems(): only values that exist on the model. */
export function targetProblems(t: FitmentTarget): string[] {
  const problems: string[] = [];
  const from = t.yearFrom ? Number(t.yearFrom) : null;
  const to = t.yearTo ? Number(t.yearTo) : null;
  if (t.yearFrom && !/^\d{4}$/.test(t.yearFrom)) problems.push('From year must be a 4-digit year');
  if (t.yearTo && !/^\d{4}$/.test(t.yearTo)) problems.push('To year must be a 4-digit year');
  if (from && to && to < from) problems.push('To year is before from year');
  if (from && t.model.yearTo && from > t.model.yearTo) problems.push(`${t.model.name} was produced until ${t.model.yearTo}`);
  if (to && t.model.yearFrom && to < t.model.yearFrom) problems.push(`${t.model.name} was produced from ${t.model.yearFrom}`);
  return problems;
}

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/**
 * Picks bike models and, per model, narrows compatibility to specific
 * variants / generations / years. Nothing is pre-selected: the admin states
 * compatibility explicitly from verified catalogue data.
 */
export function FitmentTargetsEditor({ targets, onChange, excludeModelIds = [] }: { targets: FitmentTarget[]; onChange: (t: FitmentTarget[]) => void; excludeModelIds?: string[] }) {
  const brands = useBrands('active');
  const [brandId, setBrandId] = useState('');
  const models = useModels(brandId || undefined);
  const chosen = new Set(targets.map((t) => t.model.id));
  const excluded = new Set(excludeModelIds);

  function add(m: BikeModel) {
    if (chosen.has(m.id)) return onChange(targets.filter((t) => t.model.id !== m.id));
    onChange([...targets, { model: { ...m, brandName: m.brand.name }, variantTags: [], generations: [], yearFrom: '', yearTo: '', notes: '' }]);
  }
  function update(index: number, patch: Partial<FitmentTarget>) {
    onChange(targets.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  }

  const available = (models.data ?? []).filter((m) => !m.archivedAt);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="rounded-md border">
        <div className="border-b p-2">
          <SelectFilter value={brandId} onChange={setBrandId} options={(brands.data ?? []).map((b) => ({ value: b.id, label: b.name }))} allLabel="All brands" className="sm:w-full" />
        </div>
        <ul className="max-h-80 overflow-y-auto p-1">
          {models.isLoading ? <li className="p-3 text-sm text-muted-foreground">Loading models…</li> : null}
          {!models.isLoading && available.length === 0 ? <li className="p-3 text-sm text-muted-foreground">No models for this brand.</li> : null}
          {available.map((m) => {
            const already = excluded.has(m.id);
            return (
              <li key={m.id}>
                <label className={cn('flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted', already && 'cursor-not-allowed opacity-50')}>
                  <Checkbox checked={chosen.has(m.id) || already} disabled={already} onCheckedChange={() => add(m)} />
                  <span className="flex-1">
                    {m.brand.name} {m.name}
                    <span className="ml-1 text-xs text-muted-foreground">{m.years}</span>
                  </span>
                  {already ? <span className="text-xs text-muted-foreground">mapped</span> : null}
                </label>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="grid content-start gap-3">
        {targets.length === 0 ? (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
            Select one or more bike models. Leave variants and generations empty when the part fits all of them.
          </p>
        ) : null}
        {targets.map((t, index) => {
          const problems = targetProblems(t);
          return (
            <div key={t.model.id} className="rounded-md border p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-sm font-medium">
                  {t.model.brandName} {t.model.name} <span className="text-xs font-normal text-muted-foreground">{t.model.years}</span>
                </p>
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => onChange(targets.filter((_, i) => i !== index))} aria-label="Remove model">
                  <Trash2 />
                </Button>
              </div>
              {t.model.variants.length ? (
                <div className="mb-2">
                  <p className="mb-1 text-xs text-muted-foreground">Variants (none selected = all variants)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {t.model.variants.map((v) => (
                      <button
                        type="button"
                        key={v}
                        onClick={() => update(index, { variantTags: toggle(t.variantTags, v) })}
                        className={cn('rounded-md border px-2 py-0.5 text-xs', t.variantTags.includes(v) ? 'border-slate-900 bg-slate-900 text-white' : 'hover:bg-muted')}
                        aria-pressed={t.variantTags.includes(v)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {t.model.generations.length ? (
                <div className="mb-2">
                  <p className="mb-1 text-xs text-muted-foreground">Generations (none selected = all)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {t.model.generations.map((g) => (
                      <button
                        type="button"
                        key={g}
                        onClick={() => update(index, { generations: toggle(t.generations, g) })}
                        className={cn('rounded-md border px-2 py-0.5 text-xs', t.generations.includes(g) ? 'border-slate-900 bg-slate-900 text-white' : 'hover:bg-muted')}
                        aria-pressed={t.generations.includes(g)}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="grid grid-cols-[80px_80px_1fr] gap-2">
                <Input aria-label="From year" placeholder="From yr" inputMode="numeric" value={t.yearFrom} onChange={(e) => update(index, { yearFrom: e.target.value.trim() })} />
                <Input aria-label="To year" placeholder="To yr" inputMode="numeric" value={t.yearTo} onChange={(e) => update(index, { yearTo: e.target.value.trim() })} />
                <Input aria-label="Notes" placeholder="Notes (e.g. front only, verified from parts book)" maxLength={300} value={t.notes} onChange={(e) => update(index, { notes: e.target.value })} />
              </div>
              {problems.length ? <p className="mt-1 text-xs text-destructive">{problems.join('; ')}</p> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
