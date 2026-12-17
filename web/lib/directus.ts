import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export const COOKIE = 'coldcall_session';
const base = () => process.env.DIRECTUS_URL!;

async function request(token: string, method: string, path: string, body?: unknown) {
  return fetch(base() + path, {
    method, cache: 'no-store',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

// Directus keeps honouring a token after its user is suspended, so check the account on every request.
const isActive = cache(async (token: string) => {
  const me = await request(token, 'GET', '/users/me?fields=id');
  if (!me.ok) return false;
  const id = (await me.json()).data?.id;
  if (!id) return false;
  const rows = await service<unknown[]>('GET', `/users?fields=id&filter[id][_eq]=${encodeURIComponent(id)}&filter[status][_eq]=active`);
  return rows.length > 0;
});

/** Read as the signed-in user, so Directus permissions decide what comes back. */
export async function userGet<T>(path: string): Promise<T> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || !(await isActive(token))) redirect('/login');
  const r = await request(token, 'GET', path);
  if (r.status === 401) redirect('/login');
  if (!r.ok) throw new Error(`Directus GET ${path}: ${r.status}`);
  return (await r.json()).data;
}

/** Privileged access. Only call after the caller's right to do this has been checked. */
export async function service<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await request(process.env.DIRECTUS_SERVICE_TOKEN!, method, path, body);
  const t = await r.text();
  if (!r.ok) throw new Error(`Directus ${method} ${path}: ${r.status} ${t}`);
  return t ? JSON.parse(t).data : (null as T);
}

export type User = { id: string; first_name: string | null; email: string; role: { name: string } | null };
export const currentUser = () => userGet<User>('/users/me?fields=id,first_name,email,role.name');

/** Throws unless the signed-in user is allowed to read this institution. */
export async function assertAccess(id: number) {
  if (!Number.isSafeInteger(id)) throw new Error('Invalid prospect');
  const rows = await userGet<{ id: number }[]>(`/items/institutions?fields=id&filter[id][_eq]=${id}`);
  if (!rows.length) throw new Error('You do not have access to this prospect');
}
