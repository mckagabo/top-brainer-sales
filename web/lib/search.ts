import 'server-only';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AssistantError } from '@/lib/assistant';
import { countryCode } from '@/lib/countries';

/** Keys are read from .env when needed, so adding one doesn't require restarting the app. */
function key(name: string) {
  if (process.env[name]) return process.env[name];
  try { return readFileSync(resolve(process.cwd(), '../.env'), 'utf8').match(new RegExp(`^${name}=(.+)$`, 'm'))?.[1].trim(); } catch { return undefined; }
}

async function serper(kind: 'search' | 'places', q: string, country?: string | null): Promise<any> {
  const k = key('SERPER_API_KEY');
  if (!k) throw new AssistantError('Google search isn’t connected yet. Add the Serper key with search-keys.sh.');
  const gl = countryCode(country)?.toLowerCase() ?? (/canada/i.test(country ?? '') ? 'ca' : /united states|usa|^us$/i.test(country ?? '') ? 'us' : undefined);
  let r: Response;
  try {
    r = await fetch(`${process.env.SERPER_API_BASE || 'https://google.serper.dev'}/${kind}`, {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15_000),
      headers: { 'X-API-KEY': k, 'content-type': 'application/json' }, body: JSON.stringify({ q, ...(gl && { gl }) }),
    });
  } catch { throw new AssistantError('Couldn’t reach Google search. Try again.'); }
  if (r.status === 401 || r.status === 403) throw new AssistantError('Serper refused the key. Run search-keys.sh again.');
  if (!r.ok) throw new AssistantError(`Google search answered with an error (${r.status}). Check your Serper credits.`);
  return r.json();
}

const str = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
export const httpUrl = (x: unknown) => (/^https?:\/\/[^\s]+$/i.test(str(x)) ? str(x) : '');
export const domainOf = (url: string | null | undefined) => {
  try { return new URL(url ?? '').hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
};

export type Hit = { title: string; link: string; snippet: string };
export async function google(q: string, country?: string | null): Promise<Hit[]> {
  const d = await serper('search', q, country);
  return (Array.isArray(d.organic) ? d.organic : []).map((o: any) => ({ title: str(o.title), link: httpUrl(o.link), snippet: str(o.snippet) })).filter((h: Hit) => h.link);
}

export type Place = { name: string; address: string; phone: string; website: string; category: string };
export async function places(q: string, country?: string | null): Promise<Place[]> {
  const d = await serper('places', q, country);
  return (Array.isArray(d.places) ? d.places : []).map((p: any) => ({ name: str(p.title), address: str(p.address), phone: str(p.phoneNumber), website: httpUrl(p.website), category: str(p.category || p.type) })).filter((p: Place) => p.name);
}

const DIRECTORIES = /(^|\.)(facebook|linkedin|instagram|twitter|x|youtube|wikipedia|yelp|indeed|glassdoor|tiktok|reddit|yellowpages|mapquest|google)\.[a-z.]+$/;
export async function websiteCandidates(name: string, where: string, country: string | null) {
  const seen = new Set<string>();
  return (await google(`${name} ${where} official website`, country)).filter(h => {
    const d = domainOf(h.link);
    if (!d || DIRECTORIES.test(d) || seen.has(d)) return false;
    seen.add(d); return true;
  }).slice(0, 5).map(h => ({ ...h, link: new URL(h.link).origin }));
}

export type Profile = { name: string; role: string; linkedin: string };
export async function linkedinProfiles(org: string, country: string | null): Promise<Profile[]> {
  const hits = await google(`site:linkedin.com/in "${org.replaceAll('"', '')}" (director OR dean OR president OR CEO OR principal OR founder)`, country);
  return hits.filter(h => /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/in\//i.test(h.link)).slice(0, 8).map(h => {
    const [name, ...rest] = h.title.replace(/\s*[|·]\s*LinkedIn.*$/i, '').split(/\s+[-–—]\s+/);
    return { name, role: rest.join(' - ') || h.snippet.slice(0, 140), linkedin: h.link };
  });
}

async function apollo(path: string, params: [string, string][]): Promise<any> {
  const k = key('APOLLO_API_KEY');
  if (!k) throw new AssistantError('Apollo isn’t connected yet. Add the Apollo key with search-keys.sh.');
  let r: Response;
  try {
    r = await fetch(`${process.env.APOLLO_API_BASE || 'https://api.apollo.io'}/api/v1/${path}?${new URLSearchParams(params)}`, {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(20_000),
      headers: { 'x-api-key': k, 'content-type': 'application/json', accept: 'application/json' },
    });
  } catch { throw new AssistantError('Couldn’t reach Apollo. Try again.'); }
  if (r.status === 401 || r.status === 403) throw new AssistantError('Apollo refused this request. Check that the key is a master key and that your Apollo plan includes API access.');
  if (r.status === 429) throw new AssistantError('Apollo says we’ve made too many requests. Try again in a while.');
  if (!r.ok) throw new AssistantError(`Apollo answered with an error (${r.status}). Check your Apollo credits.`);
  return r.json();
}

export type ApolloPerson = { id: string; name: string; role: string; hasEmail: boolean };
export async function apolloSearch(domain: string): Promise<ApolloPerson[]> {
  const d = await apollo('mixed_people/api_search', [['q_organization_domains_list[]', domain], ['per_page', '10'],
    ...['owner', 'founder', 'c_suite', 'partner', 'vp', 'head', 'director'].map(s => ['person_seniorities[]', s] as [string, string])]);
  return (Array.isArray(d.people) ? d.people : []).filter((p: any) => str(p.id)).map((p: any) => ({
    id: str(p.id), name: [str(p.first_name), str(p.last_name || p.last_name_obfuscated)].filter(Boolean).join(' '),
    role: str(p.title), hasEmail: p.has_email !== false,
  }));
}

export async function apolloReveal(id: string) {
  const p = (await apollo('people/match', [['id', id]])).person;
  if (!p) throw new AssistantError('Apollo had no details for this person.');
  const email = str(p.email);
  return { name: str(p.name) || [str(p.first_name), str(p.last_name)].filter(Boolean).join(' '), role: str(p.title),
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !/email_not_unlocked/.test(email) ? email : '',
    linkedin: httpUrl(p.linkedin_url).replace(/^http:/, 'https:') };
}
