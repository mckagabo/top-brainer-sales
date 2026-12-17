import 'server-only';
import { service } from '@/lib/directus';

const activeId = async (id: string | null | undefined) => {
  if (!id) return null;
  const [u] = await service<{ id: string }[]>('GET', `/users?fields=id&filter[id][_eq]=${encodeURIComponent(id)}&filter[status][_eq]=active`);
  return u?.id ?? null;
};

/** Who an incoming call is for: the prospect's owner, else whoever has the dialed number, else the founder. */
export async function resolveInbound(from?: string, to?: string) {
  let institution: { id: number; name: string; owner: string | null } | null = null;
  if (from) {
    const q = new URLSearchParams({ fields: 'institution.id,institution.name,institution.owner', 'filter[phone][_eq]': from, limit: '1' });
    institution = (await service<any[]>('GET', `/items/contacts?${q}`))[0]?.institution ?? null;
  }
  let userId = await activeId(institution?.owner);
  if (!userId && to) {
    const q = new URLSearchParams({ fields: 'assigned_to', 'filter[e164][_eq]': to, limit: '1' });
    userId = await activeId((await service<any[]>('GET', `/items/phone_numbers?${q}`))[0]?.assigned_to);
  }
  if (!userId) {
    const [admin] = await service<{ id: string }[]>('GET', `/users?fields=id&filter[email][_eq]=${encodeURIComponent(process.env.ADMIN_EMAIL!)}`);
    userId = admin?.id ?? null;
  }
  return { institution, userId };
}

/** The number an agent's outgoing calls show. Falls back to the shared default. */
export async function callerIdFor(userId: string) {
  const [n] = await service<{ e164: string }[]>('GET', `/items/phone_numbers?fields=e164&sort=id&limit=1&filter[assigned_to][_eq]=${encodeURIComponent(userId)}`);
  return n?.e164 ?? process.env.TWILIO_CALLER_ID;
}
