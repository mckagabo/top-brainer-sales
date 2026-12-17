import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { currentUser, service, type User } from '@/lib/directus';

const SERVICE_EMAIL = 'web-service@example.com';

export async function isAdmin(userId: string) {
  const u = await service('GET', `/users/${encodeURIComponent(userId)}?fields=status,role.name`);
  return u?.status === 'active' && u.role?.name === 'Administrator';
}

/** Every admin page and admin action starts here. */
export async function requireAdmin(): Promise<User> {
  const user = await currentUser();
  if (!(await isAdmin(user.id))) throw new Error('Only an admin can do this');
  return user;
}

export type Person = { id: string; name: string; email: string; status: string; active: boolean; admin: boolean };
export async function people(): Promise<Person[]> {
  const rows = await service<any[]>('GET', '/users?fields=id,first_name,last_name,email,status,role.name&sort=first_name&limit=-1');
  return rows
    .filter(u => u.email !== SERVICE_EMAIL && ['Administrator', 'Sales Agent'].includes(u.role?.name))
    .map(u => ({ id: u.id, email: u.email, status: u.status, active: u.status === 'active', admin: u.role.name === 'Administrator',
      name: u.first_name || u.email }));
}

export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

/** Replaces any earlier link for this user. Only the hash is stored. */
export async function newInviteLink(userId: string) {
  await clearInvites(userId);
  const token = randomBytes(32).toString('base64url');
  await service('POST', '/items/invites', { user: userId, token_hash: hashToken(token), expires_at: new Date(Date.now() + 72 * 3600e3).toISOString() });
  return `${process.env.APP_URL || 'http://localhost:3100'}/invite/${token}`;
}

export async function clearInvites(userId: string) {
  const rows = await service<{ id: number }[]>('GET', `/items/invites?fields=id&limit=-1&filter[user][_eq]=${userId}`);
  if (rows.length) await service('DELETE', '/items/invites', rows.map(r => r.id));
}
