import { websiteHref } from './data';
import type { SfSponsor } from './types';

type LinkIcon =
  | 'email'
  | 'phone'
  | 'website'
  | 'facebook'
  | 'instagram'
  | 'twitter'
  | 'linkedin'
  | 'youtube'
  | 'tiktok';

const STROKE_ICONS: Partial<Record<LinkIcon, string>> = {
  email: 'M3 5h18v14H3z M3 6l9 7 9-7',
  phone: 'M5 3h4l2 5-2.5 1.5a11 11 0 005 5L15 12l5 2v4a2 2 0 01-2 2A16 16 0 013 5a2 2 0 012-2z',
  website:
    'M12 3a9 9 0 100 18 9 9 0 000-18z M3 12h18 M12 3c2.5 2.8 3.5 6 3.5 9s-1 6.2-3.5 9c-2.5-2.8-3.5-6-3.5-9s1-6.2 3.5-9z',
};

/** Official Simple Icons–style brand marks (filled). */
const BRAND_PATHS: Partial<Record<LinkIcon, string>> = {
  facebook:
    'M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z',
  instagram:
    'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z',
  twitter:
    'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
  linkedin:
    'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.047-1.852-3.047-1.853 0-2.136 1.445-2.136 2.939v5.677H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  youtube:
    'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
  tiktok:
    'M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z',
};

const SOCIAL_LABELS: Record<Exclude<LinkIcon, 'email' | 'phone' | 'website'>, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  twitter: 'X',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  tiktok: 'TikTok',
};

function Icon({ name }: { name: LinkIcon }) {
  const brand = BRAND_PATHS[name];
  if (brand) {
    return (
      <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true">
        <path d={brand} />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      width="28"
      height="28"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={STROKE_ICONS[name]} />
    </svg>
  );
}

/** Email, phone, website and social links of a sponsor, as labelled pills. */
export default function SponsorContactLinks({
  sponsor,
  includeWebsite = true,
}: {
  sponsor: SfSponsor;
  includeWebsite?: boolean;
}) {
  const links: Array<{ key: string; href: string; label: string; icon: LinkIcon; external?: boolean }> = [];
  const email = sponsor.contactEmail?.trim();
  const phone = sponsor.contactPhone?.trim();
  const site = includeWebsite ? websiteHref(sponsor.websiteUrl) : null;
  if (email) links.push({ key: 'email', href: `mailto:${email}`, label: email, icon: 'email' });
  if (phone) links.push({ key: 'phone', href: `tel:${phone.replace(/\s/g, '')}`, label: phone, icon: 'phone' });
  if (site) {
    links.push({
      key: 'web',
      href: site,
      label: site.replace(/^https?:\/\//i, '').replace(/\/$/, ''),
      icon: 'website',
      external: true,
    });
  }

  const social: Array<[LinkIcon, string | null | undefined]> = [
    ['facebook', sponsor.facebookUrl],
    ['instagram', sponsor.instagramUrl],
    ['twitter', sponsor.twitterUrl],
    ['linkedin', sponsor.linkedinUrl],
    ['youtube', sponsor.youtubeUrl],
    ['tiktok', sponsor.tiktokUrl],
  ];
  for (const [icon, url] of social) {
    const href = websiteHref(url);
    if (href) {
      links.push({
        key: icon,
        href,
        label: SOCIAL_LABELS[icon],
        icon,
        external: true,
      });
    }
  }

  if (links.length === 0) return null;

  const isSocial = (icon: LinkIcon) => icon in SOCIAL_LABELS;

  return (
    <ul className="sf-sp-links" role="list">
      {links.map((l) => (
        <li key={l.key}>
          <a
            href={l.href}
            className="sf-sp-link"
            data-icon={l.icon}
            {...(l.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            aria-label={isSocial(l.icon) ? `${sponsor.name} on ${l.label}` : undefined}
          >
            <span className="sf-sp-link-icon" aria-hidden="true">
              <Icon name={l.icon} />
            </span>
            <span>{l.label}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
