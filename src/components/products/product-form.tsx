'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Plus, X } from 'lucide-react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field } from '@/components/common/filters';
import { Section } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { categoryOptions, useBrands, useCategories } from '@/hooks/use-lookups';
import { nullable, splitList } from '@/lib/format';
import { PRODUCT_STATUSES, QUALITY_GRADES, type ProductDetail } from '@/types/api';

export const GST_RATES = ['0', '0.25', '3', '5', '12', '18', '28'] as const;
const SKU_RULE = /^$|^[A-Za-z0-9][A-Za-z0-9._\-/]*$/;

const optionalInt = (max: number, label: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) <= max), `${label} must be a whole number up to ${max.toLocaleString('en-IN')}`);
const money = (label: string, required: boolean) =>
  z
    .string()
    .trim()
    .refine((v) => (v === '' ? !required : /^\d+(\.\d{1,2})?$/.test(v) && Number(v) <= 10_000_000), required ? `${label} is required (max 2 decimals)` : `${label}: up to 2 decimals`);

export const productSchema = z
  .object({
    name: z.string().trim().min(2, 'At least 2 characters').max(160),
    partNumber: z.string().trim().min(2, 'At least 2 characters').max(40),
    sku: z.string().trim().max(60).regex(SKU_RULE, 'Letters, digits, ".", "_", "-" and "/" only'),
    brandId: z.string().min(1, 'Choose a brand'),
    categoryId: z.string().min(1, 'Choose a category'),
    qualityGrade: z.enum(QUALITY_GRADES),
    status: z.enum(PRODUCT_STATUSES),
    manufacturer: z.string().trim().max(120),
    productBrand: z.string().trim().max(120),
    shortDescription: z.string().trim().max(300),
    description: z.string().trim().max(5000),
    specifications: z.array(z.object({ key: z.string().trim().max(60), value: z.string().trim().max(200) })).max(40),
    weightGrams: optionalInt(1_000_000, 'Weight'),
    lengthMm: optionalInt(10_000, 'Length'),
    widthMm: optionalInt(10_000, 'Width'),
    heightMm: optionalInt(10_000, 'Height'),
    hsnCode: z.string().trim().regex(/^$|^\d{4,8}$/, 'HSN code must be 4–8 digits'),
    gstRate: z.enum(GST_RATES),
    searchKeywords: z.string().max(2000),
    warranty: z.string().trim().max(80),
    kitContents: z.string().max(6000),
    plateNo: z.string().trim().max(20),
    plateTitle: z.string().trim().max(120),
    figNo: optionalInt(999, 'Figure number'),
    isSample: z.boolean(),
    lowStockThreshold: optionalInt(100_000, 'Low-stock threshold'),
    // Create only.
    mrp: money('MRP', false),
    price: money('Selling price', false),
    costPrice: money('Purchase cost', false),
    initialStock: optionalInt(1_000_000, 'Opening stock'),
  })
  .superRefine((v, ctx) => {
    const keys = v.specifications.map((s) => s.key.toLowerCase()).filter(Boolean);
    if (new Set(keys).size !== keys.length) ctx.addIssue({ code: 'custom', path: ['specifications'], message: 'Specification names must be unique' });
    if (splitList(v.searchKeywords).length > 30) ctx.addIssue({ code: 'custom', path: ['searchKeywords'], message: 'At most 30 keywords' });
  });

export type ProductFormValues = z.infer<typeof productSchema>;

export function productDefaults(p?: ProductDetail): ProductFormValues {
  const s = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
  return {
    name: p?.name ?? '',
    partNumber: p?.partNumber ?? '',
    sku: p?.sku ?? '',
    brandId: p?.brand.id ?? '',
    categoryId: p?.category.id ?? '',
    qualityGrade: p?.qualityGrade ?? 'OEM',
    status: p?.status ?? 'DRAFT',
    manufacturer: p?.manufacturer ?? '',
    productBrand: p?.productBrand ?? '',
    shortDescription: p?.shortDescription ?? '',
    description: p?.description ?? '',
    specifications: Object.entries(p?.specifications ?? {}).map(([key, value]) => ({ key, value })),
    weightGrams: s(p?.weightGrams),
    lengthMm: s(p?.lengthMm),
    widthMm: s(p?.widthMm),
    heightMm: s(p?.heightMm),
    hsnCode: p?.hsnCode ?? '',
    gstRate: (p ? String(p.gstRate) : '18') as ProductFormValues['gstRate'],
    searchKeywords: p?.searchKeywords.join(', ') ?? '',
    warranty: p?.warranty ?? '',
    kitContents: p?.kitContents.join('\n') ?? '',
    plateNo: p?.plateNo ?? '',
    plateTitle: p?.plateTitle ?? '',
    figNo: s(p?.figNo),
    isSample: p?.isSample ?? false,
    lowStockThreshold: s(p?.lowStockThreshold ?? 5),
    mrp: '',
    price: '',
    costPrice: '',
    initialStock: '',
  };
}

const intOrNull = (v: string) => (v === '' ? null : Number(v));

/** Form values → API body. Price/stock fields are only sent on create. */
export function productBody(v: ProductFormValues, mode: 'create' | 'edit', canSeeCost: boolean) {
  const base = {
    name: v.name,
    partNumber: v.partNumber,
    sku: nullable(v.sku),
    brandId: v.brandId,
    categoryId: v.categoryId,
    qualityGrade: v.qualityGrade,
    status: v.status,
    manufacturer: nullable(v.manufacturer),
    productBrand: nullable(v.productBrand),
    shortDescription: nullable(v.shortDescription),
    description: nullable(v.description),
    specifications: Object.fromEntries(v.specifications.filter((s) => s.key && s.value).map((s) => [s.key, s.value])),
    weightGrams: intOrNull(v.weightGrams),
    lengthMm: intOrNull(v.lengthMm),
    widthMm: intOrNull(v.widthMm),
    heightMm: intOrNull(v.heightMm),
    hsnCode: nullable(v.hsnCode),
    gstRate: Number(v.gstRate),
    searchKeywords: splitList(v.searchKeywords).map((k) => k.toLowerCase()),
    warranty: nullable(v.warranty),
    kitContents: v.kitContents
      .split('\n')
      .map((k) => k.trim())
      .filter(Boolean),
    plateNo: v.plateNo || undefined,
    plateTitle: v.plateTitle || undefined,
    figNo: v.figNo === '' ? undefined : Number(v.figNo),
    isSample: v.isSample,
    lowStockThreshold: v.lowStockThreshold === '' ? undefined : Number(v.lowStockThreshold),
  };
  if (mode === 'edit') return base;
  return {
    ...base,
    mrp: Number(v.mrp),
    price: Number(v.price),
    ...(canSeeCost && v.costPrice !== '' ? { costPrice: Number(v.costPrice) } : {}),
    initialStock: v.initialStock === '' ? 0 : Number(v.initialStock),
  };
}

export function ProductForm({
  mode,
  product,
  canSeeCost,
  submitting,
  onSubmit,
  readOnly,
}: {
  mode: 'create' | 'edit';
  product?: ProductDetail;
  canSeeCost: boolean;
  submitting: boolean;
  onSubmit: (values: ProductFormValues) => void;
  readOnly?: boolean;
}) {
  const brands = useBrands();
  const categories = useCategories();
  const form = useForm<ProductFormValues>({ resolver: zodResolver(productSchema), defaultValues: productDefaults(product) });
  const specs = useFieldArray({ control: form.control, name: 'specifications' });
  const { errors, isDirty } = form.formState;

  function submit(values: ProductFormValues) {
    if (mode === 'create') {
      let bad = false;
      if (values.mrp === '') {
        form.setError('mrp', { message: 'MRP is required' });
        bad = true;
      }
      if (values.price === '') {
        form.setError('price', { message: 'Selling price is required' });
        bad = true;
      }
      if (!bad && Number(values.price) > Number(values.mrp)) {
        form.setError('price', { message: 'Selling price cannot exceed MRP' });
        bad = true;
      }
      if (!bad && values.status === 'ACTIVE' && Number(values.price) <= 0) {
        form.setError('price', { message: 'An active product needs a selling price above zero' });
        bad = true;
      }
      if (bad) return;
    }
    onSubmit(values);
  }

  const brandList = (brands.data ?? []).filter((b) => !b.archivedAt || b.id === product?.brand.id);
  const categoryList = categoryOptions(categories.data, (c) => !c.archivedAt || c.id === product?.category.id);

  return (
    <form onSubmit={form.handleSubmit(submit)} noValidate>
      <fieldset disabled={readOnly} className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <Section title="Basic information">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Product name" htmlFor="p-name" required error={errors.name?.message} className="sm:col-span-2">
                <Input id="p-name" {...form.register('name')} aria-invalid={Boolean(errors.name)} />
              </Field>
              <Field label="OEM part number" htmlFor="p-pn" required error={errors.partNumber?.message} hint="Must be unique. Spaces and dashes are ignored when checking duplicates.">
                <Input id="p-pn" className="font-mono" {...form.register('partNumber')} aria-invalid={Boolean(errors.partNumber)} />
              </Field>
              <Field label="SKU" htmlFor="p-sku" error={errors.sku?.message} hint="Your internal stock code (optional, unique).">
                <Input id="p-sku" className="font-mono" {...form.register('sku')} />
              </Field>
              <Field label="Bike brand" required error={errors.brandId?.message}>
                <Controller
                  control={form.control}
                  name="brandId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={readOnly}>
                      <SelectTrigger className="w-full" aria-invalid={Boolean(errors.brandId)}>
                        <SelectValue placeholder={brands.isLoading ? 'Loading…' : 'Choose a brand'} />
                      </SelectTrigger>
                      <SelectContent>
                        {brandList.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            {b.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field label="Category / assembly" required error={errors.categoryId?.message}>
                <Controller
                  control={form.control}
                  name="categoryId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={readOnly}>
                      <SelectTrigger className="w-full" aria-invalid={Boolean(errors.categoryId)}>
                        <SelectValue placeholder={categories.isLoading ? 'Loading…' : 'Choose a category'} />
                      </SelectTrigger>
                      <SelectContent>
                        {categoryList.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field label="Manufacturer" htmlFor="p-mfr" error={errors.manufacturer?.message}>
                <Input id="p-mfr" {...form.register('manufacturer')} placeholder="e.g. Bajaj Auto" />
              </Field>
              <Field label="Product brand" htmlFor="p-pbrand" error={errors.productBrand?.message} hint="Brand printed on the part, if different.">
                <Input id="p-pbrand" {...form.register('productBrand')} placeholder="e.g. Endurance" />
              </Field>
              <Field label="Short description" htmlFor="p-short" error={errors.shortDescription?.message} className="sm:col-span-2">
                <Input id="p-short" {...form.register('shortDescription')} maxLength={300} />
              </Field>
              <Field label="Full description" htmlFor="p-desc" error={errors.description?.message} className="sm:col-span-2">
                <Textarea id="p-desc" rows={5} {...form.register('description')} />
              </Field>
            </div>
          </Section>

          <Section title="Specifications" description="Name / value pairs shown on the product page, e.g. Material: Steel." actions={
            <Button type="button" variant="outline" size="sm" onClick={() => specs.append({ key: '', value: '' })} disabled={readOnly || specs.fields.length >= 40}>
              <Plus /> Add
            </Button>
          }>
            {specs.fields.length === 0 ? <p className="text-sm text-muted-foreground">No specifications.</p> : null}
            <div className="grid gap-2">
              {specs.fields.map((f, index) => (
                <div key={f.id} className="flex gap-2">
                  <Input placeholder="Name" aria-label="Specification name" {...form.register(`specifications.${index}.key`)} className="w-1/3" />
                  <Input placeholder="Value" aria-label="Specification value" {...form.register(`specifications.${index}.value`)} />
                  <Button type="button" variant="ghost" size="icon" onClick={() => specs.remove(index)} aria-label="Remove specification">
                    <X />
                  </Button>
                </div>
              ))}
            </div>
            {errors.specifications?.message ? <p className="mt-2 text-xs text-destructive">{errors.specifications.message}</p> : null}
          </Section>

          <Section title="Kit, search and catalogue">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kit contents" htmlFor="p-kit" hint="One item per line." className="sm:col-span-2">
                <Textarea id="p-kit" rows={3} {...form.register('kitContents')} />
              </Field>
              <Field label="Search keywords" htmlFor="p-kw" error={errors.searchKeywords?.message} hint="Comma-separated alternative names customers search for." className="sm:col-span-2">
                <Input id="p-kw" {...form.register('searchKeywords')} placeholder="clutch plate, friction plate" />
              </Field>
              <Field label="Warranty" htmlFor="p-war" error={errors.warranty?.message}>
                <Input id="p-war" {...form.register('warranty')} placeholder="6 months" />
              </Field>
              <div className="grid grid-cols-3 gap-2">
                <Field label="Plate" htmlFor="p-plate">
                  <Input id="p-plate" {...form.register('plateNo')} placeholder="GEN" />
                </Field>
                <Field label="Fig." htmlFor="p-fig" error={errors.figNo?.message}>
                  <Input id="p-fig" inputMode="numeric" {...form.register('figNo')} />
                </Field>
                <Field label="Plate title" htmlFor="p-ptitle">
                  <Input id="p-ptitle" {...form.register('plateTitle')} />
                </Field>
              </div>
            </div>
          </Section>
        </div>

        <div className="grid content-start gap-6">
          <Section title="Status">
            <div className="grid gap-4">
              <Field label="Status" hint="Only Active products are visible to customers on mobile and web.">
                <Controller
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={readOnly}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PRODUCT_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s.charAt(0) + s.slice(1).toLowerCase()}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field label="Quality" required>
                <Controller
                  control={form.control}
                  name="qualityGrade"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={readOnly}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="OEM">OEM (genuine)</SelectItem>
                        <SelectItem value="AFTERMARKET">Aftermarket</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Controller
                control={form.control}
                name="isSample"
                render={({ field }) => (
                  <label className="flex items-center justify-between gap-3 rounded-md border p-3">
                    <span>
                      <span className="block text-sm font-medium">Sample / demo data</span>
                      <span className="block text-xs text-muted-foreground">Flag placeholder products so they can be found and removed before launch.</span>
                    </span>
                    <Switch checked={field.value} onCheckedChange={field.onChange} disabled={readOnly} />
                  </label>
                )}
              />
            </div>
          </Section>

          {mode === 'create' ? (
            <Section title="Price & opening stock" description="Later changes go through Pricing and Inventory, which keep history.">
              <div className="grid grid-cols-2 gap-3">
                <Field label="MRP (₹)" htmlFor="p-mrp" required error={errors.mrp?.message}>
                  <Input id="p-mrp" inputMode="decimal" {...form.register('mrp')} />
                </Field>
                <Field label="Selling price (₹)" htmlFor="p-price" required error={errors.price?.message}>
                  <Input id="p-price" inputMode="decimal" {...form.register('price')} />
                </Field>
                {canSeeCost ? (
                  <Field label="Purchase cost (₹)" htmlFor="p-cost" error={errors.costPrice?.message} hint="Visible only to pricing roles.">
                    <Input id="p-cost" inputMode="decimal" {...form.register('costPrice')} />
                  </Field>
                ) : null}
                <Field label="Opening stock" htmlFor="p-stock" error={errors.initialStock?.message}>
                  <Input id="p-stock" inputMode="numeric" {...form.register('initialStock')} placeholder="0" />
                </Field>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Prices include GST.</p>
            </Section>
          ) : null}

          <Section title="Tax & stock alerts">
            <div className="grid grid-cols-2 gap-3">
              <Field label="GST rate" required>
                <Controller
                  control={form.control}
                  name="gstRate"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange} disabled={readOnly}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {GST_RATES.map((r) => (
                          <SelectItem key={r} value={r}>
                            {r}%
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field label="HSN code" htmlFor="p-hsn" error={errors.hsnCode?.message}>
                <Input id="p-hsn" inputMode="numeric" {...form.register('hsnCode')} placeholder="8714" />
              </Field>
              <Field label="Low-stock alert at" htmlFor="p-low" error={errors.lowStockThreshold?.message} className="col-span-2">
                <Input id="p-low" inputMode="numeric" {...form.register('lowStockThreshold')} />
              </Field>
            </div>
          </Section>

          <Section title="Shipping dimensions">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Weight (g)" htmlFor="p-wt" error={errors.weightGrams?.message}>
                <Input id="p-wt" inputMode="numeric" {...form.register('weightGrams')} />
              </Field>
              <Field label="Length (mm)" htmlFor="p-len" error={errors.lengthMm?.message}>
                <Input id="p-len" inputMode="numeric" {...form.register('lengthMm')} />
              </Field>
              <Field label="Width (mm)" htmlFor="p-wid" error={errors.widthMm?.message}>
                <Input id="p-wid" inputMode="numeric" {...form.register('widthMm')} />
              </Field>
              <Field label="Height (mm)" htmlFor="p-hgt" error={errors.heightMm?.message}>
                <Input id="p-hgt" inputMode="numeric" {...form.register('heightMm')} />
              </Field>
            </div>
          </Section>
        </div>
      </fieldset>

      {!readOnly ? (
        <div className="sticky bottom-0 z-10 mt-6 flex items-center justify-end gap-3 border-t bg-background/95 py-3 backdrop-blur">
          {mode === 'edit' && !isDirty ? <span className="text-xs text-muted-foreground">No unsaved changes</span> : null}
          <Button type="submit" disabled={submitting || (mode === 'edit' && !isDirty)}>
            {submitting ? <Loader2 className="animate-spin" /> : null}
            {mode === 'create' ? 'Create product' : 'Save changes'}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

