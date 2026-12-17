'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { currentUser, service } from '@/lib/directus';
import { isAdmin, people } from '@/lib/admin';
import { toE164 } from '@/lib/phone';
import { exclusive } from '@/lib/prospecting';

type State = { error?: string };
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
const domain = (u: string | null) => { try { return new URL(u ?? '').hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };

export async function addProspect(_: State, f: FormData): Promise<State> {
  const user = await currentUser();
  const admin = await isAdmin(user.id);
  const s = (k: string) => String(f.get(k) ?? '').trim().slice(0, 4000);
  const name = s('name');
  if (!norm(name)) return { error: 'Enter the name of the school or organization.' };
  let website = s('website');
  if (website) {
    if (!/^https?:\/\//i.test(website)) website = `https://${website}`;
    if (!domain(website).includes('.')) return { error: 'That website doesn’t look right. Example: abccollege.ca' };
  }
  const email = s('email');
  if (email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) return { error: 'That email address doesn’t look right.' };
  let phone: string | null = null;
  if (s('phone')) {
    phone = toE164(s('phone'));
    if (!phone) return { error: 'That phone number is not valid. Example: 416 967 1111, or +44… outside Canada/USA.' };
  }
  let owner: string | null = user.id;
  if (admin) {
    owner = s('owner') || null;
    if (owner && !(await people()).some(u => u.id === owner && u.active)) return { error: 'Choose an active person.' };
  }
  const made = await exclusive(async (): Promise<{ error: string } | { id: number }> => {
  const all = await service<{ code: string | null; name: string | null; website: string | null; owner: string | null }[]>('GET', '/items/institutions?fields=code,name,website,owner&limit=-1');
  const twin = all.find(x => norm(x.name ?? '') === norm(name) || (domain(website) && domain(x.website) === domain(website)));
  if (twin) return { error: admin || twin.owner === user.id
    ? `This looks like it’s already in the list: ${twin.name} (${twin.code}). Search for it in Prospects.`
    : 'This one is already in the company’s list. Ask your admin if it should be yours.' };
  const n = Math.max(0, ...all.map(x => Number(x.code?.match(/^I-(\d+)$/)?.[1] ?? 0))) + 1;
  const inst = await service<{ id: number }>('POST', '/items/institutions', {
    code: `I-${String(n).padStart(4, '0')}`, name, website: website || null, owner, added_by: user.id,
    country: s('country') || null, city: s('city') || null, stage: 'Research', priority: s('priority') || 'Unscored',
    source: `Added by ${user.first_name || 'a team member'}`, notes: s('notes') || null, opted_out: false,
  });
  return { id: inst.id };
  });
  if ('error' in made) return made;
  const inst = made;
  if (s('contact') || email || phone)
    await service('POST', '/items/contacts', { institution: inst.id, name: s('contact') || null, role: s('role') || null, email: email || null, phone });
  revalidatePath('/', 'layout');
  redirect(admin && owner !== user.id ? '/' : `/prospects/${inst.id}`);
}
