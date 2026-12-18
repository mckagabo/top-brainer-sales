'use server';
import { revalidatePath } from 'next/cache';
import { currentUser, service } from '@/lib/directus';
import { requireAdmin, people } from '@/lib/admin';
import { exclusive, knownSchools, sameSchool, searcher, searchesToday, untouched } from '@/lib/prospecting';
import { AssistantError, planSearches, scoreCandidates } from '@/lib/assistant';
import { places } from '@/lib/search';
import { toE164 } from '@/lib/phone';

import { ALL_COUNTRIES, BUILT_IN, countryCode, searchCountries } from '@/lib/countries';

export async function addSearchCountry(name: string): Promise<{ error?: string }> {
  await requireAdmin();
  if (!ALL_COUNTRIES.includes(name)) return { error: 'Choose a country from the list.' };
  if (!(await searchCountries()).includes(name)) await service('POST', '/items/search_countries', { name });
  revalidatePath('/find');
  return {};
}

export async function removeSearchCountry(name: string): Promise<{ error?: string }> {
  await requireAdmin();
  if (BUILT_IN.includes(name)) return { error: 'That country is always available.' };
  const rows = await service<{ id: number; name: string }[]>('GET', '/items/search_countries?fields=id,name&limit=-1');
  const ids = rows.filter(r => r.name === name).map(r => r.id);
  if (ids.length) await service('DELETE', '/items/search_countries', ids);
  revalidatePath('/find');
  return {};
}

type Job = { query: string; area: string; country: string };
type Who = Awaited<ReturnType<typeof searcher>>;

/** Agents have a daily number of searches; one go (even with several searches inside) uses one. */
async function useOneSearch(userId: string, who: Who): Promise<string | null> {
  if (who.admin) return null;
  const allowed = await exclusive(async () => {
    if (await searchesToday(userId) >= who.daily) return false;
    await service('POST', '/items/search_log', { user_id: userId, searched_at: new Date().toISOString() });
    return true;
  });
  return allowed ? null : `You’ve used your ${who.daily} searches for today. You can search again tomorrow.`;
}

async function searchAndSave(userId: string, who: Who, jobs: Job[], intro = ''): Promise<{ error?: string; message?: string }> {
  const lists = await Promise.all(jobs.map(async j => (await places([j.query, j.area, j.country].filter(Boolean).join(', '), j.country)).map(p => ({ ...p, country: j.country, query: [j.query, j.area].filter(Boolean).join(', ') }))));
  const found = lists.flat();
  const [known, rows] = await Promise.all([
    knownSchools(),
    service<{ name: string | null; website: string | null; user_id: string | null }[]>('GET', '/items/candidates?fields=name,website,user_id&limit=-1'),
  ]);
  // only this person's own earlier results hide a school: what a colleague skipped can still come up
  const seen = rows.filter(r => r.user_id === userId || (who.admin && !r.user_id));
  const keep: typeof found = [];
  for (const p of found) {
    if (seen.some(x => sameSchool(x, p)) || keep.some(x => sameSchool(x, p))) continue;
    if (known.some(x => x.owner === userId && sameSchool(x, p))) continue;
    keep.push(p);
  }
  const list = keep.slice(0, Math.min(30, 20 * jobs.length));
  if (!list.length) return { message: `${intro}${found.length ? 'Everything Google found is already yours, or you skipped it before. Try other words or another city.' : 'Google found nothing for that. Try other words.'}` };
  const fresh = list.filter(p => !known.some(x => sameSchool(x, p)));
  const scores = fresh.length ? await scoreCandidates(fresh) : [];
  await service('POST', '/items/candidates', list.map(p => ({ ...p, ...(scores[fresh.indexOf(p)] ?? {}), user_id: userId, status: 'new' })));
  revalidatePath('/find');
  const taken = list.length - fresh.length;
  return { message: `${intro}Found ${fresh.length} new.${taken ? ` ${taken} already in the company’s list.` : ''}` };
}

export async function findProspects(query: string, country: string, area = ''): Promise<{ error?: string; message?: string }> {
  const user = await currentUser();
  const who = await searcher(user.id);
  if (!who.enabled) return { error: 'Searching for prospects isn’t turned on for you. Ask your admin.' };
  query = String(query).trim().slice(0, 200);
  area = String(area).trim().slice(0, 100);
  if (!query || !(await searchCountries()).includes(country)) return { error: 'Type what you are looking for.' };
  try {
    const limited = await useOneSearch(user.id, who);
    if (limited) return { error: limited };
    return await searchAndSave(user.id, who, [{ query, area, country }]);
  } catch (e) {
    if (e instanceof AssistantError) return { error: e.message };
    console.error(e);
    return { error: 'Something went wrong. Try again.' };
  }
}

/** "English schools in Florida that take international students" -> the assistant picks the searches, then the same search runs. */
export async function findFromWords(words: string): Promise<{ error?: string; message?: string }> {
  const user = await currentUser();
  const who = await searcher(user.id);
  if (!who.enabled) return { error: 'Searching for prospects isn’t turned on for you. Ask your admin.' };
  words = String(words).replace(/\s+/g, ' ').trim().slice(0, 400);
  if (words.length < 3) return { error: 'Describe who you want to find.' };
  try {
    const countries = await searchCountries();
    const plan = await planSearches(words, countries);
    if (plan.unsupported) return { error: `${plan.unsupported} isn’t in your list of countries yet.${who.admin ? ' Use “Add or remove a country”, then try again.' : ' Ask your admin to add it, then try again.'}` };
    if (!plan.searches.length) return { error: 'I couldn’t turn that into a search. Try describing the kind of school and the place, for example “English language schools in Miami”.' };
    const limited = await useOneSearch(user.id, who);
    if (limited) return { error: limited };
    const jobs = plan.searches.map(s => ({ query: s.what, area: s.where, country: s.country }));
    const intro = `Searched for: ${jobs.map(j => `${j.query}${j.area ? ` in ${j.area}` : ''} (${j.country})`).join('; ')}. `;
    return await searchAndSave(user.id, who, jobs, intro);
  } catch (e) {
    if (e instanceof AssistantError) return { error: e.message };
    console.error(e);
    return { error: 'Something went wrong. Try again.' };
  }
}

export async function decide(id: number, add: boolean, owner: string): Promise<{ error?: string }> {
  const user = await currentUser();
  const who = await searcher(user.id);
  if (!who.enabled) return { error: 'Searching for prospects isn’t turned on for you. Ask your admin.' };
  if (!Number.isSafeInteger(id)) return { error: 'Invalid request.' };
  if (!who.admin) owner = user.id; // an agent can only add for themselves
  else if (owner && !(await people()).some(u => u.id === owner && u.active)) return { error: 'Choose an active person.' };
  const result = await exclusive(async () => {
    const [c] = await service<any[]>('GET', `/items/candidates?filter[id][_eq]=${id}&filter[status][_eq]=new`);
    if (!c || (c.user_id !== user.id && !(who.admin && !c.user_id))) return { error: 'This one was already handled. Refresh the page.' };
    if (!add) { await service('PATCH', `/items/candidates/${id}`, { status: 'skipped' }); return {}; }
    if ((await knownSchools()).some(x => sameSchool(x, c))) return { error: 'Someone got there first: this school is already in the company’s list.' };
    if (!who.admin && await untouched(user.id) >= who.cap) return { error: `You have ${who.cap} schools you added and haven’t contacted yet. Call or email some of them first, then you can add more.` };
    const codes = await service<{ code: string | null }[]>('GET', '/items/institutions?fields=code&limit=-1');
    const n = Math.max(0, ...codes.map(x => Number(x.code?.match(/^I-(\d+)$/)?.[1] ?? 0))) + 1;
    const inst = await service<{ id: number }>('POST', '/items/institutions', {
      code: `I-${String(n).padStart(4, '0')}`, name: c.name, country: c.country, website: c.website || null,
      stage: 'Research', priority: c.fit || 'Unscored', owner: owner || null, added_by: user.id, source: `Google search: ${c.query}`,
      notes: [c.category, c.address, c.why].filter(Boolean).join('\n'), opted_out: false,
    });
    await service('PATCH', `/items/candidates/${id}`, { status: 'added' });
    const phone = c.phone ? toE164(c.phone, countryCode(c.country)) : null;
    if (phone) await service('POST', '/items/contacts', { institution: inst.id, name: 'Main office', role: 'Found on Google', phone });
    return {};
  });
  revalidatePath('/', 'layout');
  return result;
}
