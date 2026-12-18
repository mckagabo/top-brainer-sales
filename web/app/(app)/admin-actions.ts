'use server';
import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { service } from '@/lib/directus';
import { clearInvites, newInviteLink, people, requireAdmin, type Person } from '@/lib/admin';
import { buyNumber, connectNumber, syncNumbers } from '@/lib/twilio-api';
import { currentUser } from '@/lib/directus';
import { sendAccessEmail } from '@/lib/mail';
import { saveAccess } from '@/lib/prospecting';
import { checkNewLanguage } from '@/lib/languages';

/** Emails the link if it can. The link is shown either way, so a mail problem never blocks the admin. */
async function deliver(name: string, email: string, reset: boolean, link: string, lead = '') {
  try {
    const from = await sendAccessEmail((await currentUser()).id, { name, email, reset }, link);
    return { message: `${lead}Emailed to ${email} from ${from}. If it doesn’t arrive, you can send them this link yourself. It works once, for 3 days.`, link };
  } catch (e) {
    console.error('access email not sent:', (e as Error).message);
    const why = (e as Error).name === 'Error' ? (e as Error).message : 'something went wrong';
    return { message: `${lead}The email was NOT sent (${why}). Check Email settings, or send them this link yourself. It works once, for 3 days.`, link };
  }
}

export type AdminState = { error?: string; message?: string; link?: string };
const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

async function person(id: string, team: Person[]) {
  const p = team.find(u => u.id === id);
  if (!p) throw new UserError('That person was not found.');
  return p;
}
class UserError extends Error {}

async function moveAll(collection: string, filter: string, patch: object) {
  const rows = await service<{ id: number }[]>('GET', `/items/${collection}?fields=id&limit=-1&${filter}`);
  if (rows.length) await service('PATCH', `/items/${collection}`, { keys: rows.map(r => r.id), data: patch });
}

const actions: Record<string, (f: FormData, team: Person[]) => Promise<AdminState>> = {
  async invite(f, team) {
    const name = s(f, 'name'), email = s(f, 'email').toLowerCase();
    if (!name) throw new UserError('Enter the agent’s name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new UserError('Enter a valid email address.');
    const existing = team.find(u => u.email.toLowerCase() === email);
    if (existing) throw new UserError(existing.status === 'suspended' ? 'This person was removed before. Use Restore next to their name.' : 'Someone with this email is already on the team.');
    const [role] = await service<{ id: string }[]>('GET', '/roles?fields=id&filter[name][_eq]=Sales%20Agent');
    const user = await service('POST', '/users', { first_name: name, email, role: role.id, status: 'invited', password: randomBytes(32).toString('base64url') });
    return deliver(name, email, false, await newInviteLink(user.id), `${name} is added. `);
  },
  async link(f, team) {
    const p = await person(s(f, 'user'), team);
    if (p.admin) throw new UserError('A link can’t be created for an admin.');
    // Restoring someone: a new random password, so the old one does not come back to life.
    if (p.status === 'suspended') await service('PATCH', `/users/${p.id}`, { status: 'invited', password: randomBytes(32).toString('base64url') });
    return deliver(p.name, p.email, p.active, await newInviteLink(p.id));
  },
  async remove(f, team) {
    const p = await person(s(f, 'user'), team);
    if (p.admin) throw new UserError('An admin can’t be removed from here.');
    const to = await person(s(f, 'to'), team);
    if (to.id === p.id || !to.active) throw new UserError('Choose an active person to take over.');
    const numbersTo = s(f, 'numbers_to') ? await person(s(f, 'numbers_to'), team) : null;
    if (numbersTo && (numbersTo.id === p.id || !numbersTo.active)) throw new UserError('Choose an active person for the phone numbers.');
    // Cut access first. If a later step fails, running this again finishes the handover.
    await service('PATCH', `/users/${p.id}`, { status: 'suspended' });
    await clearInvites(p.id);
    await moveAll('institutions', `filter[owner][_eq]=${p.id}`, { owner: to.id });
    await moveAll('tasks', `filter[owner][_eq]=${p.id}&filter[status][_nin]=Done,Cancelled`, { owner: to.id });
    await moveAll('phone_numbers', `filter[assigned_to][_eq]=${p.id}`, { assigned_to: numbersTo?.id ?? null });
    return { message: `${p.name} no longer has access. Their call history is kept.` };
  },
  async assign(f, team) {
    const to = await person(s(f, 'to'), team);
    if (!to.active) throw new UserError('Choose an active person.');
    const ids = f.getAll('ids').map(Number).filter(Number.isSafeInteger);
    if (!ids.length) throw new UserError('Tick at least one prospect first.');
    await service('PATCH', '/items/institutions', { keys: ids, data: { owner: to.id } });
    // Open follow-ups go with the prospect.
    await moveAll('tasks', `filter[institution][_in]=${ids.join(',')}&filter[status][_nin]=Done,Cancelled`, { owner: to.id });
    return { message: `${ids.length} prospect${ids.length > 1 ? 's' : ''} given to ${to.name}.` };
  },
  async allocate(f, team) {
    const id = Number(s(f, 'number'));
    if (!Number.isSafeInteger(id)) throw new UserError('Invalid number.');
    const to = s(f, 'to') ? await person(s(f, 'to'), team) : null;
    if (to && !to.active) throw new UserError('Choose an active person.');
    await service('PATCH', `/items/phone_numbers/${id}`, { assigned_to: to?.id ?? null });
    return { message: to ? `Saved. ${to.name} has this number now.` : 'Saved. This number is unassigned.' };
  },
  async search(f, team) {
    const p = await person(s(f, 'user'), team);
    if (p.admin) throw new UserError('An admin can always search.');
    const daily = Number(s(f, 'daily')), cap = Number(s(f, 'cap'));
    if (!Number.isInteger(daily) || daily < 1 || daily > 500) throw new UserError('Searches per day has to be a number from 1 to 500.');
    if (!Number.isInteger(cap) || cap < 1 || cap > 5000) throw new UserError('The limit on schools has to be a number from 1 to 5000.');
    const enabled = s(f, 'enabled') === 'on';
    await saveAccess(p.id, { enabled, daily, cap });
    return { message: enabled ? `Saved. ${p.name} can search for prospects.` : `Saved. ${p.name} can’t search for prospects.` };
  },
  async addLanguage(f) {
    const name = s(f, 'name').replace(/\s+/g, ' '), prompt = s(f, 'prompt');
    try { await checkNewLanguage(name, prompt); } catch (e) { throw new UserError((e as Error).message); }
    await service('POST', '/items/languages', { name, prompt: prompt || null });
    return { message: `${name} added. Agents can choose it now.` };
  },
  async removeLanguage(f) {
    const id = Number(s(f, 'id'));
    if (!Number.isSafeInteger(id)) throw new UserError('Invalid language.');
    await service('DELETE', `/items/languages/${id}`);
    return { message: 'Removed.' };
  },
  async sync() {
    const n = await syncNumbers();
    return { message: `Up to date: ${n} number${n === 1 ? '' : 's'} in your Twilio account.` };
  },
  async connect(f) {
    await connectNumber(s(f, 'sid'));
    return { message: 'Calls to this number now come to the app.' };
  },
  async buy(f, team) {
    const to = s(f, 'to') ? await person(s(f, 'to'), team) : null;
    if (to && !to.active) throw new UserError('Choose an active person.');
    const e164 = s(f, 'e164');
    if (!/^\+1\d{10}$/.test(e164)) throw new UserError('Invalid number.');
    if (s(f, 'agree') !== 'yes') throw new UserError('Tick the box to confirm the charge.');
    await buyNumber(e164, to?.id ?? null);
    return { message: `${e164} is yours${to ? ` and assigned to ${to.name}` : ''}.` };
  },
};

export async function runAdminAction(_: AdminState, f: FormData): Promise<AdminState> {
  await requireAdmin();
  const action = s(f, '_action');
  if (!Object.hasOwn(actions, action)) return { error: 'Unknown action.' };
  try {
    const result = await actions[action](f, await people());
    revalidatePath('/', 'layout');
    return result;
  } catch (e) {
    if (e instanceof UserError || (e as Error).name === 'TwilioError') return { error: (e as Error).message };
    console.error(e);
    return { error: 'Something went wrong. Try again.' };
  }
}
