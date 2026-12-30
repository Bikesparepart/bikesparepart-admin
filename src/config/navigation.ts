import {
  BarChart3,
  LayoutDashboard,
  type LucideIcon,
  Package,
  Settings,
  ShoppingCart,
  Tag,
  Users,
  Warehouse,
} from 'lucide-react';
import type { Permission } from '@/types/api';

export interface NavTab {
  title: string;
  href: string;
  /** All listed permissions are required to show the tab. */
  permissions: Permission[];
}

/**
 * A sidebar entry. Related pages are grouped as tabs shown above the page, so
 * the sidebar stays short; the entry links to the first tab the admin may open.
 */
export interface NavSection {
  title: string;
  icon: LucideIcon;
  tabs: NavTab[];
}

export const NAVIGATION: NavSection[] = [
  { title: 'Dashboard', icon: LayoutDashboard, tabs: [{ title: 'Dashboard', href: '/', permissions: ['dashboard.read'] }] },
  { title: 'Orders', icon: ShoppingCart, tabs: [{ title: 'Orders', href: '/orders', permissions: ['orders.read'] }] },
  {
    title: 'Products',
    icon: Package,
    tabs: [
      { title: 'Products', href: '/products', permissions: ['catalog.read'] },
      { title: 'Catalogues', href: '/catalogues', permissions: ['catalog.read'] },
      { title: 'Brands', href: '/brands', permissions: ['catalog.read'] },
      { title: 'Bike models', href: '/models', permissions: ['catalog.read'] },
      { title: 'Categories', href: '/categories', permissions: ['catalog.read'] },
      { title: 'Fitment', href: '/fitment', permissions: ['catalog.read'] },
    ],
  },
  {
    title: 'Stock & prices',
    icon: Warehouse,
    tabs: [
      { title: 'Stock', href: '/inventory', permissions: ['inventory.read'] },
      { title: 'Prices', href: '/pricing', permissions: ['pricing.read'] },
    ],
  },
  { title: 'Customers', icon: Users, tabs: [{ title: 'Customers', href: '/customers', permissions: ['customers.read'] }] },
  {
    title: 'Offers',
    icon: Tag,
    tabs: [
      { title: 'Coupons', href: '/coupons', permissions: ['marketing.read'] },
      { title: 'Promotions', href: '/promotions', permissions: ['marketing.read'] },
    ],
  },
  { title: 'Reports', icon: BarChart3, tabs: [{ title: 'Reports', href: '/reports', permissions: ['reports.read'] }] },
  {
    title: 'Settings',
    icon: Settings,
    tabs: [
      { title: 'General', href: '/settings', permissions: [] },
      { title: 'Admin users', href: '/admin-users', permissions: ['admins.manage'] },
      { title: 'Roles', href: '/roles', permissions: ['admins.manage'] },
      { title: 'Activity log', href: '/audit-logs', permissions: ['audit.read'] },
    ],
  },
];

/** First path segment of a URL path: "/products/123" → "products", "/" → "". */
export const firstSegment = (path: string) => path.split('?')[0]!.split('/').filter(Boolean)[0] ?? '';

/** The section a path belongs to, matched on its first segment. */
export function sectionFor(pathname: string): NavSection | undefined {
  const segment = firstSegment(pathname);
  return NAVIGATION.find((section) => section.tabs.some((tab) => firstSegment(tab.href) === segment));
}

/** Breadcrumb labels for the first path segment, derived from NAVIGATION. */
export const SECTION_LABELS: Record<string, { label: string; group?: string }> = Object.fromEntries(
  NAVIGATION.flatMap((section) =>
    section.tabs.map((tab) => [
      firstSegment(tab.href),
      { label: tab.title, group: section.tabs.length > 1 && tab.title !== section.title ? section.title : undefined },
    ]),
  ),
);
