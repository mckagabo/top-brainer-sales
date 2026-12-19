'use client';
import { useState, useTransition } from 'react';
import { mentionedCountries } from '@/lib/country-mentions';
import { addSearchCountry, decide, findFromWords, findProspects, removeSearchCountry } from '@/app/find-actions';
import { Thinking } from './thinking';

type Row = { taken: string | null; id: number; name: string; address: string | null; phone: string | null; website: string | null; fit: string | null; why: string | null };
const rank = (f: string | null) => ['High', 'Medium', 'Low'].indexOf(f ?? '') + 1 || 4;
const tone: Record<string, string> = { High: 'bg-green-50 text-green-800', Medium: 'bg-amber-50 text-amber-800', Low: 'bg-slate-100 text-slate-600' };

export function Finder({ rows, team, countries, builtIn, all, names, limits }: { names: string[]; limits: { used: number; daily: number; waiting: number; cap: number } | null; rows: Row[]; team: { id: string; name: string }[]; countries: string[]; builtIn: string[]; all: string[] }) {
  const [area, setArea] = useState('');
  const [words, setWords] = useState('');
  const [byWords, setByWords] = useState(false);
  const [managing, setManaging] = useState(false);
  const [changing, change] = useTransition();
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState('Canada');
  const [owner, setOwner] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [searching, search] = useTransition();
  const [saving, save] = useTransition();
  const mentioned = mentionedCountries(`${query} ${area}`, names);
  const clash = mentioned.length && !mentioned.includes(country) ? mentioned[0] : '';
  const act = (id: number, add: boolean) => save(async () => {
    setError(''); setMessage('');
    const r = await decide(id, add, owner);
    if (r.error) setError(r.error);
  });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Find new prospects</h1>
      <form className="space-y-2" onSubmit={e => { e.preventDefault(); setByWords(true); search(async () => {
        setError(''); setMessage('');
        const r = await findFromWords(words);
        setError(r.error ?? ''); setMessage(r.message ?? '');
      }); }}>
        <label className="block text-sm text-slate-500" htmlFor="words">Describe who you want to find, in your own words</label>
        <div className="flex flex-wrap gap-2">
          <input id="words" className="sm:!w-auto sm:min-w-64 sm:flex-1" placeholder="e.g. English schools in Florida" maxLength={400} value={words} onChange={e => setWords(e.target.value)} />
          <button className="btn max-sm:w-full" disabled={searching || words.trim().length < 3}>{searching && byWords ? 'Working…' : 'Find them'}</button>
        </div>
        <p className="text-xs text-slate-500">The assistant chooses the searches and the country from your words, and tells you what it searched for.</p>
      </form>
      <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); setByWords(false); search(async () => {
        setError(''); setMessage('');
        const r = await findProspects(query, country, area);
        setError(r.error ?? ''); setMessage(r.message ?? '');
      }); }}>
        <input className="sm:!w-auto sm:min-w-64 sm:flex-1" placeholder="What? e.g. nursing colleges" aria-label="What to search for" value={query} onChange={e => setQuery(e.target.value)} />
        <input className="sm:!w-56" placeholder="Where? e.g. Calgary (optional)" aria-label="Area" value={area} onChange={e => setArea(e.target.value)} />
        <select className="sm:!w-44" aria-label="Country" value={country} onChange={e => setCountry(e.target.value)}>{countries.map(c => <option key={c}>{c}</option>)}</select>
        <button className="btn-quiet max-sm:w-full max-sm:py-2.5" disabled={searching || !query.trim()}>{searching && !byWords ? 'Searching…' : 'Search Google'}</button>
      </form>
      {clash && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
        Your words mention <b>{clash}</b>, but the country box says <b>{country}</b>, so Google will look inside {country} and may find nothing.{' '}
        {countries.includes(clash)
          ? <button type="button" className="font-medium underline" onClick={() => setCountry(clash)}>Search in {clash} instead</button>
          : <>{clash} isn’t in your list of countries yet. {limits ? 'Ask your admin to add it.' : 'Use “Add or remove a country” below to add it.'}</>}</p>}
      {limits && <p className="text-sm text-slate-500">{Math.max(0, limits.daily - limits.used)} of {limits.daily} searches left today · {limits.waiting} of {limits.cap} added schools waiting for your first call or email</p>}
      {!limits && <div className="text-sm">
        <button type="button" className="text-indigo-700 hover:underline" aria-expanded={managing} onClick={() => setManaging(!managing)}>{managing ? 'Done with countries' : '+ Add or remove a country'}</button>
        {managing && <div className="card mt-2 space-y-3">
          <label className="block">Add a country<select value="" disabled={changing} onChange={e => { const name = e.target.value; change(async () => {
            setError(''); setMessage('');
            const r = await addSearchCountry(name);
            if (r.error) setError(r.error); else setCountry(name);
          }); }}><option value="" disabled>Choose a country…</option>{all.filter(c => !countries.includes(c)).map(c => <option key={c}>{c}</option>)}</select></label>
          <ul className="flex flex-wrap gap-2">{countries.map(c => <li key={c} className="flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1">{c}
            {!builtIn.includes(c) && <button type="button" aria-label={`Remove ${c}`} disabled={changing} onClick={() => change(async () => {
              setError('');
              const r = await removeSearchCountry(c);
              if (r.error) setError(r.error); else if (country === c) setCountry('Canada');
            })}>✕</button>}</li>)}</ul>
        </div>}
      </div>}
      {searching && <Thinking lines={5} steps={byWords ? ['Reading what you asked for', 'Choosing the searches', 'Searching Google', 'Removing the ones you already have', 'Scoring how well each one fits TopBrainer'] : ['Searching Google', 'Removing the ones you already have', 'Checking how well each one fits TopBrainer', 'Scoring them', 'Almost ready']} />}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {message && <p className="text-sm text-slate-600">{message}</p>}
      {rows.length > 0 && !limits && <label className="flex items-center gap-2 text-sm text-slate-500">When I click Add, give the prospect to
        <select className="sm:!w-52" value={owner} onChange={e => setOwner(e.target.value)}><option value="">Nobody yet</option>
          {team.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
      <ul className="space-y-2">{[...rows].sort((a, b) => Number(!!a.taken) - Number(!!b.taken) || rank(a.fit) - rank(b.fit)).map(r => (
        <li key={r.id} className="card flex flex-wrap items-start gap-3 text-sm">
          <div className="min-w-0 basis-full space-y-1 sm:flex-1 sm:basis-0">
            <p className="font-medium">{r.name} <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${r.taken ? tone.Low : tone[r.fit ?? ''] ?? tone.Low}`}>{r.taken ?? (r.fit ? `${r.fit} fit` : 'Not scored')}</span></p>
            {r.why && <p>{r.why}</p>}
            <p className="text-slate-500">{[r.address, r.phone].filter(Boolean).join(' · ')}{r.website && <> · <a className="text-indigo-700 hover:underline" href={r.website} target="_blank" rel="noreferrer">Website</a></>}</p>
          </div>
          {!r.taken && <button className="btn max-sm:flex-1 max-sm:py-2.5" disabled={saving} onClick={() => act(r.id, true)}>Add</button>}
          <button className="btn-quiet max-sm:flex-1 max-sm:py-2.5" disabled={saving} onClick={() => act(r.id, false)}>Skip</button>
        </li>))}</ul>
      {!rows.length && <p className="text-sm text-slate-500">Nothing waiting for you. Search above, and the results will stay here until you add or skip them.</p>}
    </div>
  );
}
