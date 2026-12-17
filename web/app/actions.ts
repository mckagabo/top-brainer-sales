'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { COOKIE, assertAccess, currentUser, service, userGet } from '@/lib/directus';
import { toE164 } from '@/lib/phone';
import { OUTCOMES, STAGES } from '@/lib/constants';
import { usableTemplate } from '@/lib/templates';

type State = { error?: string; ok?: number };
const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

export async function login(_: State, f: FormData): Promise<State> {
  const r = await fetch(process.env.DIRECTUS_URL + '/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: s(f, 'email'), password: String(f.get('password') ?? '') }),
  });
  if (!r.ok) return { error: 'Wrong email or password.' };
  (await cookies()).set(COOKIE, (await r.json()).data.access_token, {
    httpOnly: true, sameSite: 'lax', secure: (process.env.PUBLIC_URL || '').startsWith('https'), maxAge: 12 * 3600, path: '/',
  });
  redirect('/');
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect('/login');
}

export async function saveContact(_: State, f: FormData): Promise<State> {
  const institution = Number(s(f, 'institution'));
  await assertAccess(institution);
  let phone: string | null = null;
  if (s(f, 'phone')) {
    phone = toE164(s(f, 'phone'));
    if (!phone) return { error: 'That phone number is not valid. Example: 416 967 1111, or +44… outside Canada/USA.' };
  }
  const data = { name: s(f, 'name') || null, role: s(f, 'role') || null, email: s(f, 'email') || null, phone };
  const id = Number(s(f, 'id'));
  if (id) {
    const own = await userGet<unknown[]>(`/items/contacts?fields=id&filter[id][_eq]=${id}&filter[institution][_eq]=${institution}`);
    if (!own.length) return { error: 'Contact not found.' };
    await service('PATCH', `/items/contacts/${id}`, data);
  } else {
    if (!Object.values(data).some(Boolean)) return { error: 'Fill in at least one field.' };
    await service('POST', '/items/contacts', { ...data, institution });
  }
  revalidatePath(`/prospects/${institution}`);
  return { ok: Date.now() };
}

export async function logOutcome(_: State, f: FormData): Promise<State> {
  const institution = Number(s(f, 'institution'));
  await assertAccess(institution);
  const user = await currentUser();
  const outcome = s(f, 'outcome'), stage = s(f, 'stage');
  if (!OUTCOMES.includes(outcome)) return { error: 'Choose what happened on the call.' };
  if (stage && !STAGES.includes(stage)) return { error: 'Invalid stage.' };
  const followUp = s(f, 'next_follow_up') || null, next = s(f, 'next_action');
  if (outcome === 'Call back later' && !followUp) return { error: 'Pick the date to call back.' };
  const templateId = Number(s(f, 'template'));
  const template = templateId ? (await usableTemplate(user.id, templateId, 'script'))?.id ?? null : null;
  await service('POST', '/items/activities', {
    institution, agent: user.id, template, channel: 'Call', direction: s(f, 'direction') === 'Inbound' ? 'Inbound' : 'Outbound',
    outcome, occurred_at: new Date().toISOString(), duration_seconds: Number(s(f, 'duration')) || null,
    summary: s(f, 'summary') || null, source: 'Agent app',
  });
  await service('PATCH', `/items/institutions/${institution}`, {
    last_contact: new Date().toISOString().slice(0, 10),
    ...(stage && { stage }), ...(next && { next_action: next }), ...(followUp && { next_follow_up: followUp }),
    ...(outcome === 'Do not call' && { opted_out: true, opt_out_note: 'Asked not to be called' }),
  });
  if (followUp && outcome !== 'Do not call') {
    const [inst] = await userGet<{ name: string; owner: string | null }[]>(`/items/institutions?fields=name,owner&filter[id][_eq]=${institution}`);
    await service('POST', '/items/tasks', {
      institution, owner: inst.owner ?? user.id, related_name: inst.name, title: next || 'Follow-up call',
      priority: 'Medium', status: 'Open', due_date: followUp, approval_status: 'Not requested',
    });
  }
  revalidatePath('/', 'layout');
  return { ok: Date.now() };
}

export async function completeTask(f: FormData) {
  const id = Number(s(f, 'id'));
  const own = await userGet<unknown[]>(`/items/tasks?fields=id&filter[id][_eq]=${id}`);
  if (!own.length) throw new Error('Task not found');
  await service('PATCH', `/items/tasks/${id}`, { status: 'Done' });
  revalidatePath('/', 'layout');
}

export async function setMainContact(institution: number, id: number): Promise<{ error?: string }> {
  await assertAccess(institution);
  if (!Number.isSafeInteger(id)) return { error: 'Invalid contact.' };
  const all = await service<{ id: number; is_main: boolean | null }[]>('GET', `/items/contacts?fields=id,is_main&filter[institution][_eq]=${institution}&limit=-1`);
  if (!all.some(c => c.id === id)) return { error: 'Contact not found.' };
  const others = all.filter(c => c.is_main && c.id !== id).map(c => c.id);
  if (others.length) await service('PATCH', '/items/contacts', { keys: others, data: { is_main: false } });
  await service('PATCH', `/items/contacts/${id}`, { is_main: true });
  revalidatePath(`/prospects/${institution}`);
  return {};
}
