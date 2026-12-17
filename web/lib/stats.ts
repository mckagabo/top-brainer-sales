import 'server-only';
import { service } from '@/lib/directus';
import { STAGES } from '@/lib/constants';

export const PERIODS = { week: 'This week', month: 'This month', all: 'All time' } as const;
export type Period = keyof typeof PERIODS;

export const GROUPS = [
  { title: 'Not contacted yet', stages: ['Research', 'Qualified', 'Draft ready'] },
  { title: 'In conversation', stages: ['Outreach sent', 'Replied', 'Discovery'] },
  { title: 'Closing', stages: ['Pilot', 'Supplier registration', 'Proposal', 'Negotiation'] },
  { title: 'Won', stages: ['Won', 'Onboarding', 'Active customer'] },
  { title: 'Lost or on hold', stages: ['Not now', 'Lost', 'Bounced'] },
];
const WON = GROUPS[3].stages;

function since(period: Period) {
  if (period === 'all') return null;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (period === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  else d.setDate(1);
  return d.toISOString();
}

export type Person = { id: string; name: string; won: number; open: number; calls: number; emails: number; replies: number; demos: number };

/** Company-wide numbers, shown to everyone. Only counts and first names leave this function: no prospect details. */
export async function stats(period: Period) {
  const from = since(period);
  const [deals, activity, users] = await Promise.all([
    service<{ stage: string | null; owner: string | null }[]>('GET', '/items/institutions?fields=stage,owner&limit=-1'),
    service<{ agent: string | null; outcome: string | null; source: string | null }[]>('GET',
      `/items/activities?fields=agent,outcome,source&limit=-1&filter[source][_in]=${encodeURIComponent('Agent app,App email')}${from ? `&filter[occurred_at][_gte]=${from}` : ''}`),
    service<{ id: string; first_name: string | null; email: string | null; status: string }[]>('GET', '/users?fields=id,first_name,email,status&limit=-1'),
  ]);
  const byStage = new Map<string, number>(STAGES.map(s => [s, 0]));
  const people = new Map<string, Person>();
  for (const u of users) if (u.email !== 'web-service@example.com')
    people.set(u.id, { id: u.id, name: u.first_name || 'Unnamed', won: 0, open: 0, calls: 0, emails: 0, replies: 0, demos: 0 });
  const closed = [...WON, ...GROUPS[4].stages];
  for (const d of deals) {
    const stage = d.stage || 'Research';
    byStage.set(stage, (byStage.get(stage) ?? 0) + 1);
    const p = d.owner ? people.get(d.owner) : null;
    if (p) { if (WON.includes(stage)) p.won++; else if (!closed.includes(stage)) p.open++; }
  }
  const total = { calls: 0, emails: 0, replies: 0, demos: 0 };
  for (const a of activity) {
    const k = a.source === 'App email' ? (a.outcome === 'Sent' ? 'emails' : a.outcome === 'Replied' ? 'replies' : null) : 'calls';
    if (!k) continue;
    const p = a.agent ? people.get(a.agent) : null;
    total[k]++; if (p) p[k]++;
    if (a.outcome === 'Demo booked') { total.demos++; if (p) p.demos++; }
  }
  const active = new Set(users.filter(u => u.status === 'active').map(u => u.id));
  const board = [...people.values()]
    .filter(p => active.has(p.id) || p.won || p.calls || p.emails)
    .sort((a, b) => b.won - a.won || b.demos - a.demos || b.replies - a.replies || (b.calls + b.emails) - (a.calls + a.emails) || a.name.localeCompare(b.name));
  const groups = GROUPS.map(g => ({ title: g.title, stages: g.stages.map(s => ({ name: s, count: byStage.get(s) ?? 0 })) }))
    .map(g => ({ ...g, count: g.stages.reduce((n, s) => n + s.count, 0) }));
  return { total, board, groups, deals: deals.length };
}

export type TemplateResult = { id: number; name: string; by: string; tried: number; good: number; won: number };

/**
 * How each template is doing. Email: schools emailed with it, and how many answered when it was the last email they got.
 * Call: calls made with it, and how many booked a demo. A won deal counts for the last template used on that school.
 */
export async function templateStats(period: Period) {
  const from = since(period);
  const [templates, acts, deals, users] = await Promise.all([
    service<{ id: number; name: string; kind: string; owner: string | null; shared: boolean }[]>('GET', '/items/templates?fields=id,name,kind,owner,shared&limit=-1'),
    service<{ institution: number | null; template: number | null; outcome: string | null; source: string; occurred_at: string }[]>('GET',
      `/items/activities?fields=institution,template,outcome,source,occurred_at&sort=id&limit=-1&filter[source][_in]=${encodeURIComponent('Agent app,App email')}`),
    service<{ id: number; stage: string | null }[]>('GET', '/items/institutions?fields=id,stage&limit=-1'),
    service<{ id: string; first_name: string | null }[]>('GET', '/users?fields=id,first_name&limit=-1'),
  ]);
  const rows = new Map(templates.map(t => [t.id, { kind: t.kind, tried: new Set<unknown>(), good: new Set<unknown>(), won: 0,
    id: t.id, name: t.name, by: users.find(u => u.id === t.owner)?.first_name || 'Team' }]));
  const inPeriod = (at: string) => !from || Date.parse(at) >= Date.parse(from);
  const lastEmail = new Map<number, { template: number | null; counts: boolean }>();
  const lastUsed = new Map<string, { school: number; template: number }>();
  acts.forEach((a, i) => {
    if (a.institution == null) return;
    const counts = inPeriod(a.occurred_at);
    if (a.source === 'App email') {
      if (a.outcome === 'Sent') {
        lastEmail.set(a.institution, { template: a.template, counts });
        const r = a.template ? rows.get(a.template) : null;
        if (r) { lastUsed.set(`email:${a.institution}`, { school: a.institution, template: r.id }); if (counts) r.tried.add(a.institution); }
      } else if (a.outcome === 'Replied') {
        const last = lastEmail.get(a.institution), r = last?.template ? rows.get(last.template) : null;
        if (r && last!.counts) r.good.add(a.institution);
      }
    } else {
      const r = a.template ? rows.get(a.template) : null;
      if (!r) return;
      lastUsed.set(`script:${a.institution}`, { school: a.institution, template: r.id });
      if (counts) { r.tried.add(i); if (a.outcome === 'Demo booked') r.good.add(i); }
    }
  });
  const won = new Set(deals.filter(d => WON.includes(d.stage ?? '')).map(d => d.id));
  for (const u of lastUsed.values()) if (won.has(u.school)) rows.get(u.template)!.won++;
  const of = (kind: string): TemplateResult[] => [...rows.values()]
    .filter(r => r.kind === kind && (r.tried.size || r.won))
    .map(r => ({ id: r.id, name: r.name, by: r.by, tried: r.tried.size, good: r.good.size, won: r.won }))
    .sort((a, b) => b.won - a.won || b.good / (b.tried || 1) - a.good / (a.tried || 1) || b.tried - a.tried);
  return { email: of('email'), script: of('script') };
}

export type Added = { id: string; name: string; added: number; contacted: number; won: number };

/** Who brought in new schools, and what became of them. All time. */
export async function addedStats(): Promise<Added[]> {
  const [rows, users] = await Promise.all([
    service<{ added_by: string; stage: string | null; last_contact: string | null }[]>('GET', '/items/institutions?fields=added_by,stage,last_contact&filter[added_by][_nnull]=true&limit=-1'),
    service<{ id: string; first_name: string | null }[]>('GET', '/users?fields=id,first_name&limit=-1'),
  ]);
  const out = new Map<string, Added>();
  for (const r of rows) {
    const a = out.get(r.added_by) ?? { id: r.added_by, name: users.find(u => u.id === r.added_by)?.first_name || 'Unnamed', added: 0, contacted: 0, won: 0 };
    a.added++;
    if (r.last_contact || !GROUPS[0].stages.includes(r.stage || 'Research')) a.contacted++;
    if (WON.includes(r.stage ?? '')) a.won++;
    out.set(r.added_by, a);
  }
  return [...out.values()].sort((a, b) => b.won - a.won || b.added - a.added || a.name.localeCompare(b.name));
}
