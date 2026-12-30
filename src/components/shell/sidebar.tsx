'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAVIGATION, sectionFor, type NavSection } from '@/config/navigation';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';

/** Sections the admin may open, each linking to its first permitted tab. */
export function useVisibleSections() {
  const { can } = useSession();
  return NAVIGATION.map((section) => ({ ...section, tabs: section.tabs.filter((tab) => can(...tab.permissions)) })).filter(
    (section) => section.tabs.length > 0,
  );
}

function NavLink({ section, active, onNavigate }: { section: NavSection; active: boolean; onNavigate?: () => void }) {
  return (
    <Link
      href={section.tabs[0]!.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900',
        active && 'bg-slate-900 text-white hover:bg-slate-900 hover:text-white',
      )}
    >
      <section.icon className="size-4 shrink-0" />
      <span className="truncate">{section.title}</span>
    </Link>
  );
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const current = sectionFor(pathname)?.title;
  const sections = useVisibleSections();
  const main = sections.filter((section) => section.title !== 'Settings');
  const settings = sections.find((section) => section.title === 'Settings');

  return (
    <nav className="flex flex-1 flex-col gap-4 px-3 py-4" aria-label="Main">
      <ul className="flex flex-col gap-1">
        {main.map((section) => (
          <li key={section.title}>
            <NavLink section={section} active={section.title === current} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
      {settings ? (
        <div className="mt-auto border-t pt-4">
          <NavLink section={settings} active={settings.title === current} onNavigate={onNavigate} />
        </div>
      ) : null}
    </nav>
  );
}

/** Tabs for the related pages of the current section, shown above list pages. */
export function SectionTabs() {
  const pathname = usePathname();
  const sections = useVisibleSections();
  const current = sectionFor(pathname);
  const section = sections.find((s) => s.title === current?.title);
  // Only on a section's top-level pages; detail and edit pages keep their own header.
  if (!section || section.tabs.length < 2 || pathname.split('/').filter(Boolean).length > 1) return null;

  return (
    <div className="-mx-4 mb-6 overflow-x-auto border-b px-4 lg:mx-0 lg:px-0">
      <nav className="flex gap-1" aria-label={`${section.title} pages`}>
        {section.tabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                '-mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-500 transition-colors hover:text-slate-900',
                active && 'border-slate-900 text-slate-900',
              )}
            >
              {tab.title}
            </Link>
          );
        })}
      </nav>
    </div>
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
