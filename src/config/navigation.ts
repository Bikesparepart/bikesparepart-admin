import {
  BadgePercent,
  Bike,
  Boxes,
  FileClock,
  FolderTree,
  IndianRupee,
  LayoutDashboard,
  Link2,
  type LucideIcon,
  Megaphone,
  Package,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Tags,
  TrendingUp,
  UserCog,
  Users,
  Warehouse,
} from 'lucide-react';
import type { Permission } from '@/types/api';

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  /** All listed permissions are required to show the item. */
  permissions: Permission[];
}

export interface NavGroup {
  title: string | null;
  items: NavItem[];
}

export const NAVIGATION: NavGroup[] = [
  { title: null, items: [{ title: 'Dashboard', href: '/', icon: LayoutDashboard, permissions: ['dashboard.read'] }] },
  {
    title: 'Catalogue',
    items: [
      { title: 'Products', href: '/products', icon: Package, permissions: ['catalog.read'] },
      { title: 'Brands', href: '/brands', icon: Tags, permissions: ['catalog.read'] },
      { title: 'Bike Models', href: '/models', icon: Bike, permissions: ['catalog.read'] },
      { title: 'Categories', href: '/categories', icon: FolderTree, permissions: ['catalog.read'] },
      { title: 'Assemblies', href: '/categories?level=ASSEMBLY', icon: Boxes, permissions: ['catalog.read'] },
      { title: 'Fitment', href: '/fitment', icon: Link2, permissions: ['catalog.read'] },
    ],
  },
  {
    title: 'Commerce',
    items: [
      { title: 'Pricing', href: '/pricing', icon: IndianRupee, permissions: ['pricing.read'] },
      { title: 'Inventory', href: '/inventory', icon: Warehouse, permissions: ['inventory.read'] },
      { title: 'Orders', href: '/orders', icon: ShoppingCart, permissions: ['orders.read'] },
      { title: 'Customers', href: '/customers', icon: Users, permissions: ['customers.read'] },
    ],
  },
  {
    title: 'Marketing',
    items: [
      { title: 'Coupons', href: '/coupons', icon: BadgePercent, permissions: ['marketing.read'] },
      { title: 'Offers & Promotions', href: '/promotions', icon: Megaphone, permissions: ['marketing.read'] },
    ],
  },
  { title: null, items: [{ title: 'Reports', href: '/reports', icon: TrendingUp, permissions: ['reports.read'] }] },
  {
    title: 'Administration',
    items: [
      { title: 'Admin Users', href: '/admin-users', icon: UserCog, permissions: ['admins.manage'] },
      { title: 'Roles & Permissions', href: '/roles', icon: ShieldCheck, permissions: ['admins.manage'] },
      { title: 'Settings', href: '/settings', icon: Settings, permissions: [] },
      { title: 'Audit Logs', href: '/audit-logs', icon: FileClock, permissions: ['audit.read'] },
    ],
  },
];

/** Breadcrumb labels for the first path segment. */
export const SECTION_LABELS: Record<string, { label: string; group?: string }> = {
  products: { label: 'Products', group: 'Catalogue' },
  brands: { label: 'Brands', group: 'Catalogue' },
  models: { label: 'Bike Models', group: 'Catalogue' },
  categories: { label: 'Categories', group: 'Catalogue' },
  fitment: { label: 'Fitment', group: 'Catalogue' },
  pricing: { label: 'Pricing', group: 'Commerce' },
  inventory: { label: 'Inventory', group: 'Commerce' },
  orders: { label: 'Orders', group: 'Commerce' },
  customers: { label: 'Customers', group: 'Commerce' },
  coupons: { label: 'Coupons', group: 'Marketing' },
  promotions: { label: 'Offers & Promotions', group: 'Marketing' },
  reports: { label: 'Reports' },
  'admin-users': { label: 'Admin Users', group: 'Administration' },
  roles: { label: 'Roles & Permissions', group: 'Administration' },
  settings: { label: 'Settings', group: 'Administration' },
  'audit-logs': { label: 'Audit Logs', group: 'Administration' },
};
