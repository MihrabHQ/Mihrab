/**
 * WHOSE ANNOUNCEMENT — the authorities whose Ramadan and Eid announcements
 * the app carries (docs/ramadan-excused-plan.md §4.10, D15, D17).
 *
 * Each one is an evening of the maintainer's attention twice a year, every
 * year, so the list grows only when he says. An entry in the published file
 * for an authority not listed here is dropped (`announcementsFile.ts`).
 *
 * "Automatic" picks the national authority of the country the location is
 * in, where this list has one, and nothing anywhere else: in Stockholm or
 * London people follow different announcements, and coordinates cannot
 * tell whose. The country comes from `countryAt`, on the phone — the
 * location never leaves it. Saudi Arabia is not among the outlines
 * `countryAt` carries (`utils/data/countryShapes.json`), so it is chosen by
 * hand; adding its outline would change a lookup that routes prayer-time
 * sources, and is the maintainer's call.
 */
import type { TFunction } from 'i18next';
import { countryAt } from '../utils/countryAt';

export const ANNOUNCEMENT_AUTHORITIES = ['sa', 'ma', 'dz', 'id'] as const;
export type AuthorityId = (typeof ANNOUNCEMENT_AUTHORITIES)[number];

/** The setting: Automatic, none (always ask), or one authority. */
export type AuthoritySetting = 'auto' | 'none' | AuthorityId;

/** The country each authority is the default for (ISO 3166 alpha-2). */
const COUNTRY: Record<AuthorityId, string> = { sa: 'SA', ma: 'MA', dz: 'DZ', id: 'ID' };

const NAMES: Record<AuthorityId, [string, string]> = {
  sa: ['hijri.authority.sa', 'Saudi Arabia'],
  ma: ['hijri.authority.ma', 'Morocco'],
  dz: ['hijri.authority.dz', 'Algeria'],
  id: ['hijri.authority.id', 'Indonesia'],
};

export function isAuthorityId(v: unknown): v is AuthorityId {
  return (ANNOUNCEMENT_AUTHORITIES as readonly unknown[]).includes(v);
}

export function coerceAuthoritySetting(v: unknown): AuthoritySetting {
  return v === 'none' || isAuthorityId(v) ? v : 'auto';
}

/** The authority that is a country's default, or null. */
export function authorityForCountry(country: string | null | undefined): AuthorityId | null {
  if (!country) return null;
  const cc = country.toUpperCase();
  return ANNOUNCEMENT_AUTHORITIES.find(a => COUNTRY[a] === cc) ?? null;
}

/** The authority in force for a setting at a place (null: none, ask). */
export function resolveAnnouncementAuthority(
  setting: unknown,
  coords: { latitude: number; longitude: number } | null,
): AuthorityId | null {
  const s = coerceAuthoritySetting(setting);
  if (s === 'none') return null;
  if (s !== 'auto') return s;
  if (!coords || (coords.latitude === 0 && coords.longitude === 0)) return null;
  return authorityForCountry(countryAt(coords.latitude, coords.longitude));
}

/** An authority's name, a plain country name in every language. */
export function authorityName(id: AuthorityId, t: TFunction): string {
  const [key, fallback] = NAMES[id];
  return t(key, fallback);
}
