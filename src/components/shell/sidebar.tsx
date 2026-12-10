'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { NAVIGATION, type NavItem } from '@/config/navigation';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';

function isActive(item: NavItem, pathname: string, level: string | null): boolean {
  const [path, query] = item.href.split('?');
  if (path === '/') return pathname === '/';
  if (!pathname.startsWith(path!)) return false;
  // "Categories" and "Assemblies" share a page; tell them apart by the level filter.
  if (path === '/categories') return query ? level === 'ASSEMBLY' : level !== 'ASSEMBLY';
  return true;
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const level = useSearchParams().get('level');
  const { can } = useSession();
  const groups = NAVIGATION.map((group) => ({ ...group, items: group.items.filter((item) => can(...item.permissions)) })).filter(
    (group) => group.items.length > 0,
  );

  return (
    <nav className="flex flex-col gap-4 px-3 py-4" aria-label="Main">
      {groups.map((group, index) => (
        <div key={group.title ?? `group-${index}`}>
          {group.title ? <p className="mb-1 px-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">{group.title}</p> : null}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = isActive(item, pathname, level);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900',
                      active && 'bg-slate-900 text-white hover:bg-slate-900 hover:text-white',
                    )}
                  >
                    <item.icon className="size-4 shrink-0" />
                    <span className="truncate">{item.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 px-5 py-4">
      <span className="flex size-7 items-center justify-center rounded-md bg-brand text-xs font-bold text-white">BS</span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold text-slate-900">BikeSparePart</span>
        <span className="block text-[11px] text-slate-500">KBS MotoParts · Admin</span>
      </span>
    </Link>
  );
}
