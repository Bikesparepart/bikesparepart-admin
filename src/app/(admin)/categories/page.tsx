'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Archive, FolderTree, Loader2, MoreHorizontal, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { ConfirmDialog, useConfirm } from '@/components/common/confirm-dialog';
import { ALL, Field, FilterBar, SearchInput, SelectFilter } from '@/components/common/filters';
import { SingleImageUpload } from '@/components/common/image-upload';
import { EmptyState, PageHeader, RequirePermission, TableState } from '@/components/common/page';
import { RecordStatus, StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAction } from '@/hooks/use-action';
import { categoryOptions } from '@/hooks/use-lookups';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatNumber, nullable } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CATEGORY_LEVELS, type Category, type CategoryLevel } from '@/types/api';

const LEVEL_LABEL: Record<CategoryLevel, string> = { CATEGORY: 'Main category', SUBCATEGORY: 'Subcategory', ASSEMBLY: 'Assembly' };
const DEPTH: Record<CategoryLevel, number> = { CATEGORY: 0, SUBCATEGORY: 1, ASSEMBLY: 2 };

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  slug: z
    .string()
    .trim()
    .max(60)
    .regex(/^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lower-case letters, digits and single hyphens'),
  level: z.enum(CATEGORY_LEVELS),
  parentId: z.string(),
  description: z.string().max(1000),
  imageUrl: z.string().nullable(),
  plateRange: z.string().trim().max(40),
  sortOrder: z.coerce.number<number>().int().min(0).max(10000),
  isActive: z.boolean(),
});
type Values = z.infer<typeof schema>;

function CategoryDrawer({
  category,
  all,
  defaults,
  open,
  onOpenChange,
}: {
  category: Category | null;
  all: Category[];
  defaults: Partial<Values>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const form = useForm<Values>({ resolver: zodResolver(schema) });
  useEffect(() => {
    if (!open) return;
    form.reset(
      category
        ? {
            name: category.name,
            slug: category.slug,
            level: category.level,
            parentId: category.parentId ?? '',
            description: category.description ?? '',
            imageUrl: category.imageUrl,
            plateRange: category.plateRange,
            sortOrder: category.sortOrder,
            isActive: category.isActive,
          }
        : { name: '', slug: '', level: 'CATEGORY', parentId: '', description: '', imageUrl: null, plateRange: '', sortOrder: 0, isActive: true, ...defaults },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, category]);

  const level = useWatch({ control: form.control, name: 'level' });
  // A parent must sit exactly one or more levels above; the API re-validates cycles and depth.
  const parents = categoryOptions(all, (c) => DEPTH[c.level] < DEPTH[level] && c.id !== category?.id && !c.archivedAt);

  const save = useAction(
    (v: Values) => {
      const body = {
        name: v.name,
        slug: v.slug || undefined,
        level: v.level,
        parentId: v.level === 'CATEGORY' ? null : v.parentId || null,
        description: nullable(v.description),
        imageUrl: v.imageUrl,
        plateRange: v.plateRange,
        sortOrder: v.sortOrder,
        isActive: v.isActive,
      };
      return category ? api.patch<Category>(`categories/${category.id}`, body) : api.post<Category>('categories', body);
    },
    { success: category ? 'Category updated' : 'Category created', invalidate: [['categories'], ['lookup', 'categories']], onSuccess: () => onOpenChange(false) },
  );
  const { errors } = form.formState;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg">
        <form
          className="flex h-full flex-col"
          noValidate
          onSubmit={form.handleSubmit((v) => {
            if (v.level !== 'CATEGORY' && !v.parentId) {
              form.setError('parentId', { message: `A ${LEVEL_LABEL[v.level].toLowerCase()} needs a parent` });
              return;
            }
            save.mutate(v);
          })}
        >
          <SheetHeader>
            <SheetTitle>{category ? `Edit ${category.name}` : 'New category'}</SheetTitle>
            <SheetDescription>Main category → subcategory → assembly. Products belong to any level.</SheetDescription>
          </SheetHeader>
          <div className="grid flex-1 content-start gap-4 overflow-y-auto px-4">
            <Field label="Name" htmlFor="c-name" required error={errors.name?.message}>
              <Input id="c-name" {...form.register('name')} />
            </Field>
            <Field label="Slug" htmlFor="c-slug" error={errors.slug?.message} hint="Leave empty to generate from the name.">
              <Input id="c-slug" {...form.register('slug')} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Level" required>
                <Controller
                  control={form.control}
                  name="level"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORY_LEVELS.map((l) => (
                          <SelectItem key={l} value={l}>
                            {LEVEL_LABEL[l]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field label="Parent" required={level !== 'CATEGORY'} error={errors.parentId?.message}>
                <Controller
                  control={form.control}
                  name="parentId"
                  render={({ field }) => (
                    <Select value={field.value || ALL} onValueChange={(v) => field.onChange(v === ALL ? '' : v)} disabled={level === 'CATEGORY'}>
                      <SelectTrigger className="w-full" aria-invalid={Boolean(errors.parentId)}>
                        <SelectValue placeholder="None (top level)" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL}>None (top level)</SelectItem>
                        {parents.map((p) => (
                          <SelectItem key={p.value} value={p.value}>
                            {p.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            </div>
            <Field label="Description" htmlFor="c-desc">
              <Textarea id="c-desc" rows={3} {...form.register('description')} />
            </Field>
            <Field label="Image">
              <Controller control={form.control} name="imageUrl" render={({ field }) => <SingleImageUpload folder="categories" value={field.value} onChange={field.onChange} />} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Plate range" htmlFor="c-plate" hint="Parts-catalogue plates, e.g. E-1 to E-9">
                <Input id="c-plate" {...form.register('plateRange')} />
              </Field>
              <Field label="Sort order" htmlFor="c-sort" error={errors.sortOrder?.message}>
                <Input id="c-sort" type="number" min={0} {...form.register('sortOrder')} />
              </Field>
            </div>
            <Controller
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <label className="flex items-center justify-between rounded-md border p-3">
                  <span className="text-sm font-medium">Visible to customers</span>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </label>
              )}
            />
          </div>
          <SheetFooter>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" /> : null}
              {category ? 'Save changes' : 'Create'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function CategoriesView() {
  const { can } = useSession();
  const canWrite = can('catalog.write');
  const urlLevel = useSearchParams().get('level');
  const assembliesOnly = urlLevel === 'ASSEMBLY';
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const query = useQuery({
    queryKey: ['categories', status],
    queryFn: () => api.get<Category[]>('categories', { status: status || undefined }),
  });
  const [editing, setEditing] = useState<Category | null>(null);
  const [defaults, setDefaults] = useState<Partial<Values>>({});
  const [drawer, setDrawer] = useState(false);
  const archive = useConfirm<Category>();
  const remove = useConfirm<Category>();
  const invalidate = [['categories'], ['lookup', 'categories']];
  const setArchived = useAction((v: { c: Category; archived: boolean }) => api.post(`categories/${v.c.id}/${v.archived ? 'archive' : 'restore'}`), {
    success: (_r, v) => `${v.c.name} ${v.archived ? 'archived' : 'restored'}`,
    invalidate,
  });
  const destroy = useAction((c: Category) => api.delete(`categories/${c.id}`), { success: 'Category deleted', invalidate });

  const all = useMemo(() => query.data ?? [], [query.data]);
  const byId = useMemo(() => new Map(all.map((c) => [c.id, c])), [all]);
  const rows = useMemo(() => {
    const tree = categoryOptions(all);
    const term = search.toLowerCase();
    return tree.filter(({ category }) => {
      if (assembliesOnly && category.level !== 'ASSEMBLY') return false;
      return !term || category.name.toLowerCase().includes(term) || category.slug.includes(term);
    });
  }, [all, search, assembliesOnly]);

  function openNew(preset: Partial<Values>) {
    setEditing(null);
    setDefaults(preset);
    setDrawer(true);
  }

  return (
    <>
      <PageHeader
        title={assembliesOnly ? 'Assemblies' : 'Categories'}
        description={
          assembliesOnly
            ? 'Assemblies are the deepest level (e.g. Clutch assembly) and usually map to parts-catalogue plates.'
            : 'The catalogue hierarchy shared by the mobile app and website. Categories with products or children cannot be deleted.'
        }
        actions={
          canWrite ? (
            <Button onClick={() => openNew(assembliesOnly ? { level: 'ASSEMBLY' } : {})}>
              <Plus /> {assembliesOnly ? 'Add assembly' : 'Add category'}
            </Button>
          ) : null
        }
      />
      <div className="rounded-lg border bg-card">
        <FilterBar
          actions={
            assembliesOnly ? (
              <Button variant="link" size="sm" asChild>
                <Link href="/categories">Show full hierarchy</Link>
              </Button>
            ) : (
              <Button variant="link" size="sm" asChild>
                <Link href="/categories?level=ASSEMBLY">Assemblies only</Link>
              </Button>
            )
          }
        >
          <SearchInput value={search} onChange={setSearch} placeholder="Search by name" />
          <SelectFilter
            value={status}
            onChange={setStatus}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
              { value: 'archived', label: 'Archived' },
              { value: 'all', label: 'All, incl. archived' },
            ]}
            allLabel="Active & inactive"
          />
        </FilterBar>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Level</TableHead>
              {assembliesOnly ? <TableHead>Parent</TableHead> : null}
              <TableHead>Plates</TableHead>
              <TableHead className="text-right">Products</TableHead>
              <TableHead className="text-right">Children</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
              columns={assembliesOnly ? 8 : 7}
              onRetry={() => void query.refetch()}
              empty={<EmptyState icon={FolderTree} title={search ? 'Nothing matches this search' : 'Nothing here yet'} />}
            />
            {rows.map(({ category: c, depth }) => (
              <TableRow key={c.id}>
                <TableCell>
                  <span className={cn('flex items-center gap-2', !assembliesOnly && !search && depth > 0 && 'text-muted-foreground')} style={{ paddingLeft: !assembliesOnly && !search ? depth * 20 : 0 }}>
                    {!assembliesOnly && !search && depth > 0 ? <span aria-hidden>└</span> : null}
                    <span className={cn(depth === 0 || assembliesOnly ? 'font-medium text-foreground' : 'text-foreground')}>{c.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">{c.slug}</span>
                  </span>
                </TableCell>
                <TableCell>
                  <StatusBadge status={c.level} label={LEVEL_LABEL[c.level]} tone={c.level === 'ASSEMBLY' ? 'info' : 'neutral'} />
                </TableCell>
                {assembliesOnly ? <TableCell className="text-sm">{c.parentId ? (byId.get(c.parentId)?.name ?? '—') : '—'}</TableCell> : null}
                <TableCell className="text-xs text-muted-foreground">{c.plateRange || '—'}</TableCell>
                <TableCell className="text-right tabular-nums">
                  <Link href={`/products?categoryId=${c.id}`} className="hover:underline">
                    {formatNumber(c.productCount)}
                  </Link>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(c.childCount)}</TableCell>
                <TableCell>
                  <RecordStatus isActive={c.isActive} archivedAt={c.archivedAt} />
                </TableCell>
                <TableCell>
                  {canWrite ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${c.name}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            setEditing(c);
                            setDrawer(true);
                          }}
                        >
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        {c.level !== 'ASSEMBLY' && !c.archivedAt ? (
                          <DropdownMenuItem onSelect={() => openNew({ level: c.level === 'CATEGORY' ? 'SUBCATEGORY' : 'ASSEMBLY', parentId: c.id })}>
                            <Plus /> Add {c.level === 'CATEGORY' ? 'subcategory' : 'assembly'}
                          </DropdownMenuItem>
                        ) : null}
                        {c.archivedAt ? (
                          <DropdownMenuItem onSelect={() => setArchived.mutate({ c, archived: false })}>
                            <RotateCcw /> Restore
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onSelect={() => archive.ask(c)}>
                            <Archive /> Archive
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => remove.ask(c)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <CategoryDrawer category={editing} all={all} defaults={defaults} open={drawer} onOpenChange={setDrawer} />
      <ConfirmDialog
        open={archive.open}
        onOpenChange={archive.onOpenChange}
        title={`Archive ${archive.target?.name ?? ''}?`}
        description="Archived categories are hidden from customers. Products in it stay assigned and can be moved later."
        confirmLabel="Archive"
        onConfirm={() => setArchived.mutateAsync({ c: archive.target!, archived: true })}
      />
      <ConfirmDialog
        open={remove.open}
        onOpenChange={remove.onOpenChange}
        title={`Delete ${remove.target?.name ?? ''} permanently?`}
        description={
          remove.target && (remove.target.productCount > 0 || remove.target.childCount > 0)
            ? `It has ${remove.target.productCount} product(s) and ${remove.target.childCount} child categories, so the server will refuse. Archive it instead.`
            : 'This cannot be undone.'
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => destroy.mutateAsync(remove.target!)}
      />
    </>
  );
}

export default function CategoriesPage() {
  return (
    <RequirePermission permissions={['catalog.read']}>
      <Suspense>
        <CategoriesView />
      </Suspense>
    </RequirePermission>
  );
}
