'use server';
import { revalidatePath } from 'next/cache';
import { currentUser, service } from '@/lib/directus';
import { isAdmin, people } from '@/lib/admin';
import { setDefaultRow, visibleTemplates } from '@/lib/templates';
import type { Kind } from '@/lib/assistant';

type Result = { error?: string };
type Input = { id?: number; name: string; kind: Kind; mode: string; body: string; assign: string };

export async function saveTemplate(input: Input): Promise<Result> {
  const user = await currentUser();
  const admin = await isAdmin(user.id);
  const name = String(input.name).trim().slice(0, 120), body = String(input.body).trim();
  if (!name) return { error: 'Give the template a name.' };
  if (!body) return { error: 'Paste or write the template text.' };
  if (body.length > 8000) return { error: 'That template is too long. Keep it under 8,000 characters.' };
  if (!['script', 'email', 'linkedin'].includes(input.kind) || !['exact', 'inspired'].includes(input.mode)) return { error: 'Invalid template.' };
  let who: { owner: string; shared: boolean } | { shared: boolean } = { owner: user.id, shared: false };
  if (admin) {
    if (input.assign === 'team') who = input.id ? { shared: true } : { owner: user.id, shared: true };
    else {
      if (!(await people()).some(p => p.id === input.assign)) return { error: 'Choose who the template is for.' };
      who = { owner: input.assign, shared: false };
    }
  }
  const data = { name, body, mode: input.mode, ...who };
  if (input.id) {
    const t = (await visibleTemplates(user.id, admin)).find(t => t.id === input.id);
    if (!t || (!admin && (t.shared || t.owner !== user.id))) return { error: 'You can’t change this template.' };
    await service('PATCH', `/items/templates/${t.id}`, data); // the kind never changes, so its results stay comparable
  } else await service('POST', '/items/templates', { ...data, kind: input.kind, archived: false });
  revalidatePath('/', 'layout');
  return {};
}

export async function removeTemplate(id: number): Promise<Result> {
  const user = await currentUser();
  const admin = await isAdmin(user.id);
  const t = (await visibleTemplates(user.id, admin)).find(t => t.id === id);
  if (!t || (!admin && (t.shared || t.owner !== user.id))) return { error: 'You can’t remove this template.' };
  await service('PATCH', `/items/templates/${t.id}`, { archived: true }); // kept, so the Dashboard still knows its name
  revalidatePath('/', 'layout');
  return {};
}

export async function shareTemplate(id: number): Promise<Result> {
  const user = await currentUser();
  if (!(await isAdmin(user.id))) return { error: 'Only an admin can give a template to the team.' };
  const t = (await visibleTemplates(user.id, true)).find(t => t.id === id);
  if (!t) return { error: 'Template not found.' };
  await service('PATCH', `/items/templates/${t.id}`, { shared: true });
  revalidatePath('/', 'layout');
  return {};
}

export async function setDefault(kind: Kind, id: number, on: boolean, team: boolean): Promise<Result> {
  const user = await currentUser();
  if (team && !(await isAdmin(user.id))) return { error: 'Only an admin can set the team default.' };
  const t = (await visibleTemplates(user.id)).find(t => t.id === id && t.kind === kind && (!team || t.shared));
  if (!t) return { error: 'Template not found.' };
  await setDefaultRow(team ? 'team' : user.id, kind, on ? id : null);
  revalidatePath('/', 'layout');
  return {};
}
