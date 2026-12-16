import type { TenantSettingsDTO } from '@/types';

/** Fallback values used while settings load or if a field is empty. */
export const TENANT_CONTACT_FALLBACKS = {
  tenantName: 'Maryland Strikers Sports Club',
  shortName: 'MD Strikers',
  description:
    'Maryland Strikers Sports Club — community football across Maryland and the D.C. area.',
  addressLine1: '13881 Hopkins Rd',
  city: 'Germantown',
  stateProvince: 'MD',
  zipCode: '20874',
  country: 'United States',
  email: 'mdstrikersinc@gmail.com',
  phoneNumber: '+1 240 593 8510',
  facebookUrl: 'https://www.facebook.com/MD-Strikers-Soccer-Sports-Club-100075880582177/',
  instagramUrl: 'https://www.instagram.com/mdstrikers',
  youtubeUrl: 'https://www.youtube.com/@mdstrikersinc',
} as const;

type ContactLike = Partial<
  Pick<
    TenantSettingsDTO,
    | 'tenantName'
    | 'description'
    | 'addressLine1'
    | 'addressLine2'
    | 'city'
    | 'stateProvince'
    | 'zipCode'
    | 'country'
    | 'email'
    | 'phoneNumber'
    | 'facebookUrl'
    | 'instagramUrl'
    | 'twitterUrl'
    | 'linkedinUrl'
    | 'youtubeUrl'
    | 'tiktokUrl'
  >
> | null | undefined;

function pick(value: string | null | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed || fallback;
}

export function resolveTenantContact(settings?: ContactLike) {
  return {
    tenantName: pick(settings?.tenantName, TENANT_CONTACT_FALLBACKS.tenantName),
    description: pick(settings?.description, TENANT_CONTACT_FALLBACKS.description),
    addressLine1: pick(settings?.addressLine1, TENANT_CONTACT_FALLBACKS.addressLine1),
    addressLine2: settings?.addressLine2?.trim() || '',
    city: pick(settings?.city, TENANT_CONTACT_FALLBACKS.city),
    stateProvince: pick(settings?.stateProvince, TENANT_CONTACT_FALLBACKS.stateProvince),
    zipCode: pick(settings?.zipCode, TENANT_CONTACT_FALLBACKS.zipCode),
    country: pick(settings?.country, TENANT_CONTACT_FALLBACKS.country),
    email: pick(settings?.email, TENANT_CONTACT_FALLBACKS.email),
    phoneNumber: pick(settings?.phoneNumber, TENANT_CONTACT_FALLBACKS.phoneNumber),
  };
}

/** Single-line address for copy buttons / legal blocks. */
export function formatTenantStreetAddress(
  settings?: ContactLike,
  { multiline = false }: { multiline?: boolean } = {},
): string {
  const c = resolveTenantContact(settings);
  const cityLine = [c.city, c.stateProvince].filter(Boolean).join(', ');
  const cityZip = [cityLine, c.zipCode].filter(Boolean).join(' ');
  const parts = [c.addressLine1, c.addressLine2, cityZip, c.country].filter(Boolean);
  return multiline ? parts.join('\n') : parts.join(', ');
}

/** Compact "City, ST ZIP" line without street. */
export function formatTenantCityStateZip(settings?: ContactLike): string {
  const c = resolveTenantContact(settings);
  const cityLine = [c.city, c.stateProvince].filter(Boolean).join(', ');
  return [cityLine, c.zipCode].filter(Boolean).join(' ');
}

/** Google Maps query string. */
export function formatTenantMapQuery(settings?: ContactLike): string {
  const c = resolveTenantContact(settings);
  return [c.addressLine1, c.city, c.stateProvince, c.zipCode].filter(Boolean).join(', ');
}

/** Normalize display phone to tel:+digits href. */
export function tenantTelHref(phone?: string | null): string {
  const digits = (phone || TENANT_CONTACT_FALLBACKS.phoneNumber).replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return `tel:${digits}`;
  const only = digits.replace(/\D/g, '');
  if (only.length === 10) return `tel:+1${only}`;
  if (only.length === 11 && only.startsWith('1')) return `tel:+${only}`;
  return `tel:+${only}`;
}

export type TenantSocialKey =
  | 'facebook'
  | 'instagram'
  | 'twitter'
  | 'linkedin'
  | 'youtube'
  | 'tiktok';

export type TenantSocialLink = {
  key: TenantSocialKey;
  href: string;
  label: string;
};

const SOCIAL_META: { key: TenantSocialKey; field: keyof NonNullable<ContactLike>; label: string }[] = [
  { key: 'facebook', field: 'facebookUrl', label: 'MD Strikers on Facebook' },
  { key: 'instagram', field: 'instagramUrl', label: 'MD Strikers on Instagram' },
  { key: 'twitter', field: 'twitterUrl', label: 'MD Strikers on X (Twitter)' },
  { key: 'linkedin', field: 'linkedinUrl', label: 'MD Strikers on LinkedIn' },
  { key: 'youtube', field: 'youtubeUrl', label: 'MD Strikers on YouTube' },
  { key: 'tiktok', field: 'tiktokUrl', label: 'MD Strikers on TikTok' },
];

/** Social links present on settings (or fallbacks for facebook/instagram/youtube when settings null). */
export function tenantSocialLinks(settings?: ContactLike): TenantSocialLink[] {
  const source = settings ?? {
    facebookUrl: TENANT_CONTACT_FALLBACKS.facebookUrl,
    instagramUrl: TENANT_CONTACT_FALLBACKS.instagramUrl,
    youtubeUrl: TENANT_CONTACT_FALLBACKS.youtubeUrl,
  };

  return SOCIAL_META.flatMap(({ key, field, label }) => {
    const href = (source?.[field] as string | undefined)?.trim();
    if (!href) return [];
    return [{ key, href, label }];
  });
}

/** One-line "Org, address. Phone X. Email Y." for about/sponsor blurb. */
export function formatTenantContactBlurb(settings?: ContactLike): {
  orgAndAddress: string;
  phone: string;
  email: string;
} {
  const c = resolveTenantContact(settings);
  const address = formatTenantStreetAddress(settings);
  return {
    orgAndAddress: `${c.tenantName}, ${address}`,
    phone: c.phoneNumber,
    email: c.email,
  };
}
