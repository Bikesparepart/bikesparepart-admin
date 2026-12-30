'use client';

import { useQuery } from '@tanstack/react-query';
import { Bell, KeyRound, LogOut, Menu, Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Fragment, useEffect, useState } from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { firstSegment, SECTION_LABELS } from '@/config/navigation';
import { useSession } from '@/hooks/use-session';
import { useVisibleSections } from './sidebar';
import { api } from '@/lib/api';
import { formatDate, formatMoney, initials } from '@/lib/format';
import type { CustomerListItem, DashboardSummary, OrderListItem, Paginated, ProductListItem } from '@/types/api';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUB_LABELS: Record<string, string> = { new: 'New', import: 'Import', edit: 'Edit' };

function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 0) {
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>Dashboard</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );
  }
  const section = SECTION_LABELS[segments[0]!];
  const crumbs: { label: string; href?: string }[] = [];
  if (section?.group) crumbs.push({ label: section.group });
  crumbs.push({ label: section?.label ?? segments[0]!, href: segments.length > 1 ? `/${segments[0]}` : undefined });
  for (const segment of segments.slice(1)) crumbs.push({ label: UUID.test(segment) ? 'Details' : (SUB_LABELS[segment] ?? segment) });

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {crumbs.map((crumb, index) => (
          <Fragment key={`${crumb.label}-${index}`}>
            {index > 0 ? <BreadcrumbSeparator /> : null}
            <BreadcrumbItem className={index === 0 && crumbs.length > 2 ? 'hidden md:inline-flex' : undefined}>
              {index === crumbs.length - 1 ? (
                <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
              ) : crumb.href ? (
                <BreadcrumbLink asChild>
                  <Link href={crumb.href}>{crumb.label}</Link>
                </BreadcrumbLink>
              ) : (
                <span>{crumb.label}</span>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

function useDebounced(value: string, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Ctrl/⌘+K search across pages, products, orders and customers the admin may see. */
function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const term = useDebounced(text.trim());
  const router = useRouter();
  const { can } = useSession();
  const enabled = open && term.length >= 2;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const products = useQuery({
    queryKey: ['global-search', 'products', term],
    queryFn: () => api.get<Paginated<ProductListItem>>('products', { search: term, limit: 5 }),
    enabled: enabled && can('catalog.read'),
  });
  const orders = useQuery({
    queryKey: ['global-search', 'orders', term],
    queryFn: () => api.get<Paginated<OrderListItem>>('orders', { search: term, limit: 5 }),
    enabled: enabled && can('orders.read'),
  });
  const customers = useQuery({
    queryKey: ['global-search', 'customers', term],
    queryFn: () => api.get<Paginated<CustomerListItem>>('customers', { search: term, limit: 5 }),
    enabled: enabled && can('customers.read'),
  });

  // Every page stays searchable, including the old names ("inventory", "audit logs").
  const pages = useVisibleSections().flatMap((section) =>
    section.tabs.map((tab) => ({
      href: tab.href,
      icon: section.icon,
      title: tab.title === section.title ? tab.title : `${section.title} · ${tab.title}`,
      keywords: firstSegment(tab.href).replace(/-/g, ' '),
    })),
  );
  const go = (href: string) => {
    setOpen(false);
    setText('');
    router.push(href);
  };
  const loading = enabled && (products.isFetching || orders.isFetching || customers.isFetching);

  return (
    <>
      <Button variant="outline" className="hidden w-64 justify-start text-muted-foreground md:inline-flex" onClick={() => setOpen(true)}>
        <Search /> Search…
        <kbd className="ml-auto rounded border bg-muted px-1.5 text-[10px]">Ctrl K</kbd>
      </Button>
      <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen(true)} aria-label="Search">
        <Search />
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Search pages, products, orders and customers">
        <CommandInput placeholder="Search part number, product, order code, customer…" value={text} onValueChange={setText} />
        <CommandList>
          <CommandEmpty>{loading ? 'Searching…' : term.length < 2 ? 'Type at least 2 characters.' : 'No results.'}</CommandEmpty>
          <CommandGroup heading="Pages">
            {pages.map((page) => (
              <CommandItem key={page.href} value={`page ${page.title} ${page.keywords}`} onSelect={() => go(page.href)}>
                <page.icon /> {page.title}
              </CommandItem>
            ))}
          </CommandGroup>
          {products.data?.data.length ? (
            <CommandGroup heading="Products">
              {products.data.data.map((p) => (
                <CommandItem key={p.id} value={`product ${p.id} ${term}`} onSelect={() => go(`/products/${p.id}`)}>
                  <span className="font-mono text-xs">{p.partNumber}</span>
                  <span className="truncate">{p.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {orders.data?.data.length ? (
            <CommandGroup heading="Orders">
              {orders.data.data.map((o) => (
                <CommandItem key={o.id} value={`order ${o.id} ${term}`} onSelect={() => go(`/orders/${o.id}`)}>
                  <span className="font-mono text-xs">{o.orderCode}</span>
                  <span className="truncate">{o.customer.fullName}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{formatMoney(o.total)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {customers.data?.data.length ? (
            <CommandGroup heading="Customers">
              {customers.data.data.map((c) => (
                <CommandItem key={c.id} value={`customer ${c.id} ${term}`} onSelect={() => go(`/customers/${c.id}`)}>
                  <span className="truncate">{c.fullName}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{c.mobileNumber}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
        </CommandList>
      </CommandDialog>
    </>
  );
}

/** Operational alerts from the dashboard summary: low stock, new orders, expiring campaigns. */
function Notifications() {
  const { can } = useSession();
  const enabled = can('dashboard.read');
  const summary = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => api.get<DashboardSummary>('dashboard'),
    enabled,
    refetchInterval: 5 * 60_000,
  });
  const data = summary.data;
  const items: { key: string; text: string; href: string }[] = [];
  if (data?.orders?.byStatus.PLACED) items.push({ key: 'placed', text: `${data.orders.byStatus.PLACED} order(s) awaiting confirmation`, href: '/orders' });
  if (data?.catalog?.outOfStock) items.push({ key: 'oos', text: `${data.catalog.outOfStock} active product(s) out of stock`, href: '/inventory' });
  if (data?.catalog?.lowStock) items.push({ key: 'low', text: `${data.catalog.lowStock} active product(s) low on stock`, href: '/inventory' });
  for (const c of data?.marketing?.expiringCoupons ?? []) items.push({ key: `c-${c.id}`, text: `Coupon ${c.code} ends ${formatDate(c.endsAt)}`, href: `/coupons/${c.id}` });
  for (const p of data?.marketing?.expiringPromotions ?? []) items.push({ key: `p-${p.id}`, text: `"${p.title}" ends ${formatDate(p.endsAt)}`, href: `/promotions/${p.id}` });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Notifications${items.length ? ` (${items.length})` : ''}`} className="relative">
          <Bell />
          {items.length ? <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-brand" /> : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b px-3 py-2 text-sm font-medium">Notifications</div>
        {!enabled ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">Alerts are available to roles with dashboard access.</p>
        ) : summary.isLoading ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">Loading…</p>
        ) : summary.isError ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">Could not load alerts.</p>
        ) : items.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
        ) : (
          <ul className="max-h-80 overflow-y-auto py-1">
            {items.map((item) => (
              <li key={item.key}>
                <Link href={item.href} className="block px-3 py-2 text-sm hover:bg-muted">
                  {item.text}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

function ProfileMenu() {
  const { admin, signOut } = useSession();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-9 gap-2 px-1.5" aria-label="Account menu">
          <Avatar className="size-7">
            <AvatarFallback className="bg-slate-900 text-[11px] text-white">{initials(admin.fullName)}</AvatarFallback>
          </Avatar>
          <span className="hidden text-left leading-tight lg:block">
            <span className="block text-sm font-medium">{admin.fullName}</span>
            <span className="block text-[11px] text-muted-foreground">{admin.roleLabel}</span>
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <p className="text-sm font-medium">{admin.fullName}</p>
          <p className="truncate text-xs text-muted-foreground">{admin.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <KeyRound /> Change password
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => void signOut()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { signOut } = useSession();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-white/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onOpenMenu} aria-label="Open navigation">
        <Menu />
      </Button>
      <div className="min-w-0 flex-1">
        <Breadcrumbs />
      </div>
      <GlobalSearch />
      <Notifications />
      <ProfileMenu />
      <Button variant="ghost" size="icon" onClick={() => void signOut()} aria-label="Sign out" className="hidden sm:inline-flex">
        <LogOut />
      </Button>
    </header>
  );
}
