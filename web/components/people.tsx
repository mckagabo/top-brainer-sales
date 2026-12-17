'use client';
import { useState, useTransition } from 'react';
import { Thinking } from './thinking';
import { addProfile, findApollo, findLinkedin, findWebsite, revealApollo, setWebsite } from '@/app/assistant-actions';

type Profile = { name: string; role: string; linkedin: string };
type Person = { id: string; name: string; role: string; hasEmail: boolean };
type Site = { title: string; link: string; snippet: string };
const link = 'text-indigo-700 hover:underline';

export function PeopleCard({ institution, website, saved }: { institution: number; website: string | null; saved: string[] }) {
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [sites, setSites] = useState<Site[] | null>(null);
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const run = (work: () => Promise<any>, then: (r: any) => void) => start(async () => {
    setError(''); setNote('');
    const r = await work();
    if (r.error) setError(r.error); else then(r);
  });
  return (
    <section className="card space-y-3 text-sm">
      <h2 className="text-base font-medium">Find on the web</h2>
      <div className="flex flex-wrap gap-2">
        {!website && <button type="button" className="btn" disabled={pending} onClick={() => run(() => findWebsite(institution), r => setSites(r.sites))}>Find their website</button>}
        <button type="button" className="btn-quiet" disabled={pending} onClick={() => run(() => findLinkedin(institution), r => setProfiles(r.profiles))}>Find people on LinkedIn</button>
        <button type="button" className="btn-quiet" disabled={pending} onClick={() => run(() => findApollo(institution), r => setPeople(r.people))}>Find decision makers in Apollo</button>
      </div>
      {pending && <Thinking lines={3} steps={['Searching', 'Looking through the results', 'Almost ready']} />}
      {error && <p className="text-red-600">{error}</p>}
      {note && <p className="text-green-700">{note}</p>}
      {!website && sites && <div className="space-y-2"><h3 className="font-medium">Which one is their website?</h3>
        {sites.map(s => <div key={s.link} className="flex items-start gap-2 rounded-lg bg-slate-50 p-2">
          <div className="min-w-0 flex-1"><a className={link} href={s.link} target="_blank" rel="noreferrer">{s.title || s.link}</a><p className="break-words text-xs text-slate-500">{s.link} · {s.snippet}</p></div>
          <button type="button" className="btn-quiet" disabled={pending} onClick={() => run(() => setWebsite(institution, s.link), () => { setSites(null); setNote('Website saved. You can research this prospect now.'); })}>This is it</button>
        </div>)}
        {!sites.length && <p className="text-slate-500">Google didn’t show a likely website.</p>}
      </div>}
      {profiles && <div className="space-y-2"><h3 className="font-medium">On LinkedIn</h3>
        {profiles.map(p => <div key={p.linkedin} className="flex items-start gap-2 rounded-lg bg-slate-50 p-2">
          <div className="min-w-0 flex-1"><a className={link} href={p.linkedin} target="_blank" rel="noreferrer">{p.name}</a><p className="text-xs text-slate-500">{p.role}</p></div>
          {saved.includes(p.linkedin) ? <span className="text-xs text-green-700">In contacts</span>
            : <button type="button" className="btn-quiet" disabled={pending} onClick={() => run(() => addProfile(institution, p), () => setNote(`Added ${p.name}.`))}>Add to contacts</button>}
        </div>)}
        {profiles.length ? <p className="text-xs text-slate-500">From Google. Open the profile and check they still work there.</p> : <p className="text-slate-500">No profiles found.</p>}
      </div>}
      {people && <div className="space-y-2"><h3 className="font-medium">In Apollo</h3>
        {people.map(p => <div key={p.id} className="flex items-start gap-2 rounded-lg bg-slate-50 p-2">
          <div className="min-w-0 flex-1"><p className="font-medium">{p.name}</p><p className="text-xs text-slate-500">{p.role}</p></div>
          {done.includes(p.id) ? <span className="text-xs text-green-700">In contacts</span> : p.hasEmail
            ? <button type="button" className="btn-quiet" disabled={pending} onClick={() => run(() => revealApollo(institution, p.id), r => { setDone(d => [...d, p.id]); setNote(r.note); })}>Get email · 1 credit</button>
            : <span className="text-xs text-slate-400">No email</span>}
        </div>)}
        {people.length ? <p className="text-xs text-slate-500">Looking is free. Getting someone’s email uses one Apollo credit.</p> : <p className="text-slate-500">Apollo doesn’t know anyone senior there.</p>}
      </div>}
    </section>
  );
}
