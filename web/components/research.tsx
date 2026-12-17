'use client';
import { useState, useTransition } from 'react';
import { addFromResearch, researchProspect } from '@/app/assistant-actions';
import type { Research } from '@/lib/assistant';
import { Thinking } from './thinking';

type Props = { institution: number; blocked: boolean; saved: { id: number; data: Research } | null; phones: string[]; emails: string[] };
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const digits = (s: string) => s.replace(/\D/g, '').slice(-10);

export function ResearchCard({ institution, blocked, saved, phones, emails }: Props) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'research' | 'phone' | 'email'>('');
  const [pending, start] = useTransition();
  const run = (what: 'research' | 'phone' | 'email') => {
    setError(''); setBusy(what); // before the transition, or it only shows once the work is over
    start(async () => {
      const r = what === 'research' ? await researchProspect(institution) : await addFromResearch(institution, saved!.id, what);
      if (r.error) setError(r.error);
    });
  };
  const d = saved?.data;
  const add = (field: 'phone' | 'email', have: boolean) => have
    ? <span className="text-xs text-green-700">In contacts</span>
    : <button type="button" className="btn-quiet !py-1" disabled={pending} onClick={() => run(field)}>Add to contacts</button>;
  const link = 'text-indigo-700 hover:underline';
  return (
    <section className="card space-y-3 text-sm">
      <div className="flex items-center gap-2"><h2 className="mr-auto text-base font-medium">About this prospect</h2>
        {!blocked && <button type="button" className={d ? 'btn-quiet' : 'btn'} disabled={pending} onClick={() => run('research')}>
          {pending && busy === 'research' ? 'Researching…' : d ? 'Research again' : 'Research this prospect'}</button>}
      </div>
      {pending && busy === 'research' && <Thinking scan lines={6} steps={['Opening their website', 'Reading their pages', 'Searching Google for news', 'Working out why they are a good fit', 'Writing it up', 'Almost ready']} />}
      {error && <p className="text-red-600">{error}</p>}
      {!d && <p className="text-slate-500">{blocked ? 'This prospect asked not to be contacted.' : 'Looks up what they do, why they are a good fit, and their public contact details.'}</p>}
      {d && <>
        <p>{d.summary}</p>
        {d.why && <div><h3 className="font-medium">Why this is a good opportunity</h3><p>{d.why}</p></div>}
        {d.approach && <div><h3 className="font-medium">How to approach them</h3><p>{d.approach}</p></div>}
        {(d.address || d.phone || d.email || d.contact_page) && <div className="space-y-2 rounded-lg bg-slate-50 p-3">
          <h3 className="font-medium">Contact details found online</h3>
          {d.address && <p>{d.address} · <a className={link} target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.address)}`}>Map</a></p>}
          {d.phone && <div className="flex items-center gap-2"><span className="mr-auto">{d.phone}</span>{add('phone', phones.some(p => digits(p) === digits(d.phone)))}</div>}
          {d.email && <div className="flex items-center gap-2"><span className="mr-auto min-w-0 break-words">{d.email}</span>{add('email', emails.some(e => e.toLowerCase() === d.email.toLowerCase()))}</div>}
          {d.contact_page && <p><a className={link} target="_blank" rel="noreferrer" href={d.contact_page}>Their contact page</a></p>}
        </div>}
        <p className="text-xs text-slate-500">Found by AI, check before you rely on it. Sources: {d.sources.map((u, i) => <span key={u}>{i > 0 && ', '}<a className={link} target="_blank" rel="noreferrer" href={u}>{host(u)}</a></span>)}</p>
      </>}
    </section>
  );
}
