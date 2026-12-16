'use client';

import Link from 'next/link';
import { useFcHeaderLinks } from './FcHeaderLinksProvider';
import type { FcNavItem } from './fcUnitedNavLinks';

type FooterLink = { href: string; label: string };

/** Always shown: these pages exist for every club. */
const ALWAYS = new Set(['/', '/about', '/contacts']);

function navHrefs(items: FcNavItem[]): Set<string> {
  const hrefs = new Set<string>();
  for (const item of items) {
    if (item.href) hrefs.add(item.href.split('?')[0]);
    for (const child of item.children ?? []) hrefs.add(child.href.split('?')[0]);
  }
  return hrefs;
}

/**
 * Footer quick links follow the server-built header menu, so the footer never
 * links to a section the header hid because it has no published records.
 * Without the header context (rare), the full list is shown.
 */
export function FcFooterQuickLinks({ links, className }: { links: FooterLink[]; className: string }) {
  const nav = useFcHeaderLinks();
  const allowed = nav ? navHrefs(nav) : null;
  const visible = allowed ? links.filter((l) => ALWAYS.has(l.href) || allowed.has(l.href)) : links;
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-2">
      {visible.map((l) => (
        <li key={l.href} className="min-w-0">
          <Link href={l.href} className={className}>
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
