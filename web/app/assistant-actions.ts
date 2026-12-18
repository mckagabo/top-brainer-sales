'use server';
import { revalidatePath } from 'next/cache';
import { assertAccess, currentUser, service, userGet } from '@/lib/directus';
import { AssistantError, askN8n, buildPrompt, buildResearchPrompt, parseReply, parseResearch, readResearch, type Kind } from '@/lib/assistant';
import { toE164 } from '@/lib/phone';
import { languages } from '@/lib/languages';
import { usableTemplate } from '@/lib/templates';
import { apolloReveal, apolloSearch, domainOf, linkedinProfiles, websiteCandidates, type ApolloPerson, type Profile } from '@/lib/search';

type Result = { error?: string; ok?: boolean };

export async function generateDraft(institution: number, kind: Kind, language: string, contactId: number | null, note: string, templateId: number | null = null): Promise<Result> {
  await assertAccess(institution);
  if (!['script', 'email', 'linkedin'].includes(kind) || !(await languages()).some(l => l.code === language)) return { error: 'Invalid request.' };
  const user = await currentUser();
  const [p] = await userGet<{ opted_out: boolean }[]>(`/items/institutions?fields=opted_out&filter[id][_eq]=${institution}`);
  if (p.opted_out) return { error: 'This prospect asked not to be contacted.' };
  try {
    const template = templateId ? await usableTemplate(user.id, templateId, kind) : null;
    if (templateId && !template) return { error: 'That template isn’t available any more. Choose another one.' };
    const prompt = await buildPrompt(institution, kind, language, contactId, String(note).slice(0, 1000), user.first_name || 'the TopBrainer team', template);
    const draft = parseReply(kind, await askN8n(kind, prompt));
    await service('POST', '/items/ai_drafts', { ...draft, institution, kind, language, author: user.id, template: template?.id ?? null });
  } catch (e) {
    if (e instanceof AssistantError) return { error: e.message };
    console.error(e);
    return { error: 'Something went wrong. Try again.' };
  }
  revalidatePath(`/prospects/${institution}`);
  return { ok: true };
}

export async function saveDraft(institution: number, id: number, subject: string, body: string): Promise<Result> {
  await assertAccess(institution);
  if (!Number.isSafeInteger(id)) return { error: 'Invalid draft.' };
  const own = await userGet<unknown[]>(`/items/ai_drafts?fields=id&filter[id][_eq]=${id}&filter[institution][_eq]=${institution}`);
  if (!own.length) return { error: 'Draft not found.' };
  await service('PATCH', `/items/ai_drafts/${id}`, { subject: String(subject), body: String(body) });
  revalidatePath(`/prospects/${institution}`);
  return { ok: true };
}

export async function researchProspect(institution: number): Promise<Result> {
  await assertAccess(institution);
  const user = await currentUser();
  const [p] = await userGet<{ opted_out: boolean }[]>(`/items/institutions?fields=opted_out&filter[id][_eq]=${institution}`);
  if (p.opted_out) return { error: 'This prospect asked not to be contacted.' };
  try {
    const { prompt, pages } = await buildResearchPrompt(institution);
    const found = parseResearch(await askN8n('research', prompt), pages);
    await service('POST', '/items/ai_drafts', { institution, kind: 'research', language: 'en', author: user.id, body: JSON.stringify(found) });
  } catch (e) {
    if (e instanceof AssistantError) return { error: e.message };
    console.error(e);
    return { error: 'Something went wrong. Try again.' };
  }
  revalidatePath(`/prospects/${institution}`);
  return { ok: true };
}

/** Copies the phone or email from saved research into the contacts, only when the agent clicks. */
export async function addFromResearch(institution: number, id: number, field: 'phone' | 'email'): Promise<Result> {
  await assertAccess(institution);
  if (!Number.isSafeInteger(id) || !['phone', 'email'].includes(field)) return { error: 'Invalid request.' };
  const [row] = await userGet<{ body: string }[]>(`/items/ai_drafts?fields=body&filter[id][_eq]=${id}&filter[institution][_eq]=${institution}&filter[kind][_eq]=research`);
  const found = row && readResearch(row.body);
  if (!found || !found[field]) return { error: 'Research not found.' };
  const value = field === 'phone' ? toE164(found.phone) : found.email;
  if (!value) return { error: 'That doesn’t look like a valid phone number. Check it on their website and add it by hand.' };
  const contacts = await service<{ id: number; email: string | null; phone: string | null }[]>('GET', `/items/contacts?fields=id,email,phone&filter[institution][_eq]=${institution}&limit=-1`);
  if (!contacts.some(x => (x[field] ?? '').toLowerCase() === value.toLowerCase()))
    await service('POST', '/items/contacts', { institution, name: 'Main office', role: 'Found by research', [field]: value });
  revalidatePath(`/prospects/${institution}`);
  return { ok: true };
}

type Inst = { name: string; city: string | null; region: string | null; country: string | null; website: string | null; opted_out: boolean };
async function prospect(institution: number) {
  await assertAccess(institution);
  const [p] = await userGet<Inst[]>(`/items/institutions?fields=name,city,region,country,website,opted_out&filter[id][_eq]=${institution}`);
  if (p.opted_out) throw new AssistantError('This prospect asked not to be contacted.');
  return p;
}
async function attempt<T extends object>(work: () => Promise<T>): Promise<T | { error: string }> {
  try { return await work(); } catch (e) {
    if (e instanceof AssistantError) return { error: e.message };
    if ((e as any)?.digest) throw e; // Next.js redirects
    console.error(e);
    return { error: 'Something went wrong. Try again.' };
  }
}

export async function findWebsite(institution: number) {
  return attempt(async () => {
    const p = await prospect(institution);
    return { sites: await websiteCandidates(p.name, [p.city, p.region].filter(Boolean).join(' '), p.country) };
  });
}

export async function setWebsite(institution: number, url: string) {
  return attempt(async () => {
    await prospect(institution);
    if (!domainOf(url) || !/^https?:/i.test(url)) throw new AssistantError('That isn’t a valid website address.');
    await service('PATCH', `/items/institutions/${institution}`, { website: new URL(url).origin });
    revalidatePath(`/prospects/${institution}`);
    return { ok: true };
  });
}

export async function findLinkedin(institution: number): Promise<{ error: string } | { profiles: Profile[] }> {
  return attempt(async () => {
    const p = await prospect(institution);
    return { profiles: await linkedinProfiles(p.name, p.country) };
  });
}

export async function addProfile(institution: number, person: Profile) {
  return attempt(async () => {
    await prospect(institution);
    const linkedin = String(person.linkedin);
    if (!/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/in\/[^\s]+$/i.test(linkedin)) throw new AssistantError('That isn’t a LinkedIn profile link.');
    const have = await service<unknown[]>('GET', `/items/contacts?fields=id&filter[institution][_eq]=${institution}&filter[linkedin][_eq]=${encodeURIComponent(linkedin)}`);
    if (!have.length) await service('POST', '/items/contacts', { institution, linkedin, name: String(person.name).slice(0, 200), role: String(person.role).slice(0, 300) });
    revalidatePath(`/prospects/${institution}`);
    return { ok: true };
  });
}

export async function findApollo(institution: number): Promise<{ error: string } | { people: ApolloPerson[] }> {
  return attempt(async () => {
    const p = await prospect(institution);
    let domain = domainOf(p.website);
    if (!domain) throw new AssistantError('Apollo searches by website. Find their website first.');
    return { people: await apolloSearch(domain) };
  });
}

/** Uses one Apollo credit, so it only runs from the agent's click on that person. */
export async function revealApollo(institution: number, personId: string) {
  return attempt(async () => {
    await prospect(institution);
    if (!/^[\w-]{1,80}$/.test(personId)) throw new AssistantError('Invalid person.');
    const found = await apolloReveal(personId);
    if (!found.email && !found.linkedin) throw new AssistantError('Apollo has no email or LinkedIn profile for this person.');
    await service('POST', '/items/contacts', { institution, name: found.name || null, role: found.role || null, email: found.email || null, linkedin: found.linkedin || null });
    revalidatePath(`/prospects/${institution}`);
    return { ok: true, note: found.email ? `Added ${found.name} with their email.` : `Added ${found.name}. Apollo had no email, only LinkedIn.` };
  });
}
