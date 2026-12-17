import 'server-only';
import { service } from '@/lib/directus';

const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const SKIP = new Set(['EU', 'EZ', 'UN', 'QO', 'ZZ', 'XA', 'XB', 'SU', 'UK', 'DD', 'BU', 'CS', 'YU', 'ZR', 'TP', 'FX', 'NT', 'AN', 'YD', 'VD', 'RH', 'NH', 'DY', 'HV']);
const byName = new Map<string, string>();
for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
  const code = String.fromCharCode(a, b), name = SKIP.has(code) ? null : names.of(code);
  if (name && !byName.has(name)) byName.set(name, code);
}
export const ALL_COUNTRIES = [...byName.keys()].sort((a, b) => a.localeCompare(b));
/** Two-letter code for a country name, e.g. "Rwanda" -> "RW". */
export const countryCode = (name: string | null | undefined) => byName.get(name ?? '');

export const BUILT_IN = ['Canada', 'United States'];
export async function searchCountries() {
  const rows = await service<{ name: string }[]>('GET', '/items/search_countries?fields=name&sort=name&limit=-1');
  return [...BUILT_IN, ...rows.map(r => r.name).filter(n => !BUILT_IN.includes(n))];
}
