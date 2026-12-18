import { notFound } from 'next/navigation';
import { currentUser, userGet } from '@/lib/directus';
import { mailboxOf, teammates } from '@/lib/mail';
import { SendEmail } from '@/components/mail';
import { ContactRow, OutcomeForm } from '@/components/prospect-forms';
import { Assistant } from '@/components/assistant';
import { languages } from '@/lib/languages';
import { ResearchCard } from '@/components/research';
import { PeopleCard } from '@/components/people';
import { readResearch } from '@/lib/assistant';
import { defaultRows, pickDefaults, visibleTemplates } from '@/lib/templates';
type Inst = Record<string, any>;
export default async function Prospect({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ skip?: string }> }) {
  const skip = (await searchParams).skip;
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const [list, contacts, activities, drafts, researched] = await Promise.all([
    userGet<Inst[]>(`/items/institutions?filter[id][_eq]=${id}`),
    userGet<any[]>(`/items/contacts?filter[institution][_eq]=${id}&sort=id`),
    userGet<any[]>(`/items/activities?filter[institution][_eq]=${id}&sort=-id`),
    userGet<any[]>(`/items/ai_drafts?fields=id,kind,language,subject,body,template&filter[institution][_eq]=${id}&filter[kind][_in]=script,email,linkedin&sort=-id&limit=40`),
    userGet<{ id: number; body: string }[]>(`/items/ai_drafts?fields=id,body&filter[institution][_eq]=${id}&filter[kind][_eq]=research&sort=-id&limit=1`),
  ]);
  const found = researched[0] ? readResearch(researched[0].body) : null;
  const p = list[0];
  if (!p) notFound();
  contacts.sort((a, b) => Number(!!b.is_main) - Number(!!a.is_main));
  const me = await currentUser();
  const [mailbox, team, templates, defaults] = await Promise.all([mailboxOf(me.id), teammates(me.id), visibleTemplates(me.id), defaultRows()]);
  const scripts = templates.filter(t => t.kind === 'script').map(t => ({ id: t.id, name: t.name }));
  const scriptUsed = drafts.find(d => d.kind === 'script')?.template;
  const web = /^https?:\/\//i.test(p.website ?? '') ? p.website : null;
  const info: [string, any][] = [['Location', [p.city, p.region, p.country].filter(Boolean).join(', ')], ['Priority', p.priority], ['Reply status', p.reply_status],
    ['Next action', p.next_action], ['Next follow-up', p.next_follow_up], ['Use case', p.use_case], ['Existing LMS', p.existing_lms], ['Package', p.package], ['Notes', p.notes]];
  return (
    <div className="space-y-5">
      <div><h1 className="text-xl font-semibold">{p.name}</h1>
        <p className="text-sm text-slate-500">{p.code} · {p.stage}{web && <> · <a className="text-indigo-700 hover:underline" href={web} target="_blank" rel="noreferrer">Website</a></>}</p></div>
      {skip && /^[\d,]+$/.test(skip) && <div className="flex items-center gap-3 rounded-md bg-indigo-50 p-3 text-sm">
        <span className="mr-auto">This is your next prospect to work on.</span><a className="btn-quiet" href={`/next?skip=${skip}`}>Skip, show me another</a></div>}
      {p.opted_out && <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">This prospect asked not to be contacted. Calling is disabled.</p>}
      {['Lost', 'Not now'].includes(p.stage) && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">This prospect is marked “{p.stage}”. Read the notes before calling.</p>}
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="space-y-5 lg:col-span-3">
          <ResearchCard institution={id} blocked={p.opted_out} saved={found && { id: researched[0].id, data: found }}
            phones={contacts.map(c => c.phone).filter(Boolean)} emails={contacts.map(c => c.email).filter(Boolean)} />
          <section className="card space-y-3"><h2 className="font-medium">Contacts</h2>
            {contacts.map(c => <ContactRow key={c.id} institution={id} name={p.name} contact={c} blocked={p.opted_out} />)}
            <ContactRow institution={id} name={p.name} blocked />
          </section>
          {!p.opted_out && <PeopleCard institution={id} website={web} saved={contacts.map(c => c.linkedin).filter(Boolean)} />}
          <section className="card"><h2 className="mb-3 font-medium">About</h2>
            <dl className="space-y-2 text-sm">{info.filter(([, v]) => v).map(([k, v]) => (
              <div key={k}><dt className="text-xs uppercase text-slate-500">{k}</dt><dd className="whitespace-pre-wrap break-words">{v}</dd></div>))}</dl>
          </section>
        </div>
        <div className="space-y-5 lg:col-span-2">
          <Assistant languages={(await languages()).map(l => ({ code: l.code, name: l.name }))} templates={templates.map(t => ({ id: t.id, name: t.name, kind: t.kind }))} defaults={pickDefaults(defaults, templates, me.id)} canSend={!!mailbox && contacts.some(c => c.email)} institution={id} drafts={drafts} contacts={contacts.map(c => ({ id: c.id, label: c.name || c.email || c.phone || 'Unnamed contact', email: c.email }))} blocked={p.opted_out} />
          {!p.opted_out && <SendEmail school={p.name} team={team} institution={id} connected={mailbox?.address ?? null} draft={drafts.find(d => d.kind === 'email') ?? null}
            contacts={contacts.map(c => ({ id: c.id, name: c.name, role: c.role, email: c.email }))} />}
          <section className="card"><h2 className="mb-3 font-medium">Log the call</h2><OutcomeForm institution={id} stage={p.stage ?? ''} templates={scripts} used={scripts.some(t => t.id === scriptUsed) ? scriptUsed : 0} /></section>
          <section className="card"><h2 className="mb-3 font-medium">History</h2>
            <ul className="space-y-3 text-sm">{activities.map(a => (
              <li key={a.id} className="border-l-2 border-slate-200 pl-3">
                <p className="text-xs text-slate-500">{a.occurred_at ? new Date(a.occurred_at).toLocaleDateString('en-CA') : 'Date unknown'} · {a.channel} · {a.direction}{a.duration_seconds ? ` · ${Math.ceil(a.duration_seconds / 60)} min` : ''}</p>
                {a.outcome && <p className="font-medium">{a.outcome}</p>}
                {a.summary && <p className="whitespace-pre-wrap">{a.summary}</p>}
              </li>))}</ul>
            {!activities.length && <p className="text-sm text-slate-500">No history yet.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
