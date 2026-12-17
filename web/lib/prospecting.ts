import 'server-only';
import { service } from '@/lib/directus';
import { isAdmin } from '@/lib/admin';

export const DEFAULTS = { daily: 15, cap: 50 };
type Row = { id: number; user_id: string; enabled: boolean | null; daily_limit: number | null; untouched_cap: number | null };
export type Access = { enabled: boolean; daily: number; cap: number };
const read = (r: Row | undefined): Access => ({ enabled: !!r?.enabled, daily: r?.daily_limit ?? DEFAULTS.daily, cap: r?.untouched_cap ?? DEFAULTS.cap });
const rows = () => service<Row[]>('GET', '/items/search_access?sort=id&limit=-1');

export async function accessByUser() {
  const all = await rows();
  return (userId: string) => read(all.find(r => r.user_id === userId));
}
export async function saveAccess(userId: string, a: Access) {
  const old = (await rows()).find(r => r.user_id === userId);
  const data = { user_id: userId, enabled: a.enabled, daily_limit: a.daily, untouched_cap: a.cap };
  if (old) await service('PATCH', `/items/search_access/${old.id}`, data); else await service('POST', '/items/search_access', data);
}

/** What this person may do on Find prospects. Admins have no limits. */
export async function searcher(userId: string) {
  if (await isAdmin(userId)) return { admin: true, enabled: true, daily: Infinity, cap: Infinity };
  return { admin: false, ...read((await rows()).find(r => r.user_id === userId)) };
}

export async function searchesToday(userId: string) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const [{ count }] = await service<any[]>('GET', `/items/search_log?aggregate[count]=*&filter[user_id][_eq]=${encodeURIComponent(userId)}&filter[searched_at][_gte]=${start.toISOString()}`);
  return Number(count);
}

/** Schools this person added themselves, still has, and hasn't contacted yet. */
export async function untouched(userId: string) {
  const id = encodeURIComponent(userId);
  const [{ count }] = await service<any[]>('GET', `/items/institutions?aggregate[count]=*&filter[added_by][_eq]=${id}&filter[owner][_eq]=${id}&filter[last_contact][_null]=true&filter[stage][_in]=${encodeURIComponent('Research,Qualified,Draft ready')}`);
  return Number(count);
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
const domain = (u: string | null) => { try { return new URL(u ?? '').hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
type Known = { name: string | null; website: string | null; owner: string | null };
export const knownSchools = () => service<Known[]>('GET', '/items/institutions?fields=name,website,owner&limit=-1');
export const sameSchool = (a: { name: string | null; website: string | null }, b: { name: string | null; website: string | null }) =>
  (!!norm(a.name ?? '') && norm(a.name ?? '') === norm(b.name ?? '')) || (!!domain(a.website) && domain(a.website) === domain(b.website));

/** One at a time, so two people clicking at the same moment can't both get the same school or go over a limit. */
export function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const g = globalThis as any;
  const run = (g.__prospectLock ?? Promise.resolve()).then(work, work);
  g.__prospectLock = run.catch(() => {});
  return run;
}
