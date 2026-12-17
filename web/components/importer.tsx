'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import type { Plan } from '@/lib/sheets';

type Done = { added: number; contacts: number; filled: number; replaced: number };
const card = 'rounded-xl border border-slate-200 bg-surface p-4';
const n = (x: number, one: string, many = one + 's') => `${x} ${x === 1 ? one : many}`;

export function Importer({ team }: { team: { id: string; name: string }[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [use, setUse] = useState<Set<string>>(new Set());
  const [owner, setOwner] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Done | null>(null);

  async function send(f: File, step: 'preview' | 'import') {
    setBusy(true); setError('');
    const body = new FormData();
    body.set('file', f); body.set('step', step);
    if (step === 'import') { body.set('owner', owner); body.set('useFile', JSON.stringify([...use])); }
    try {
      const r = await fetch('/api/prospects/import', { method: 'POST', body });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      if (j.done) { setDone(j.done); setPlan(null); } else setPlan(j.plan);
    } catch (e) {
      setError((e as Error).message || 'That didn’t work. Choose the file again and retry.');
    }
    setBusy(false);
  }
  function reset() {
    setFile(null); setPlan(null); setUse(new Set()); setDone(null); setError('');
    if (input.current) input.current.value = '';
  }
  const pick = (key: string, fromFile: boolean) => setUse(s => {
    const next = new Set(s);
    if (fromFile) next.add(key); else next.delete(key);
    return next;
  });
  const changes = plan ? plan.add.length + plan.fills.length + plan.newContacts.length + use.size : 0;

  if (done) return (
    <div className={`${card} space-y-3`}>
      <p className="font-medium">Done ✓</p>
      <p className="text-sm">{n(done.added, 'school')} added, {n(done.contacts, 'contact')} added, {n(done.filled, 'empty field')} filled in, {n(done.replaced, 'value')} replaced.</p>
      <div className="flex gap-2"><Link href="/" className="btn">See prospects</Link><button className="btn-quiet" onClick={reset}>Upload another file</button></div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className={`${card} space-y-3`}>
        <label className="block text-sm font-medium">Your file (.xlsx or .csv)
          <input ref={input} type="file" accept=".xlsx,.csv" className="mt-2" disabled={busy}
            onChange={e => { const f = e.target.files?.[0] ?? null; setFile(f); setPlan(null); setUse(new Set()); setError(''); if (f) send(f, 'preview'); }} /></label>
        <p className="text-xs text-slate-500">Not sure about the columns? <a className="underline" href="/api/prospects/export?template" download>Download the empty template</a></p>
        {busy && !plan && <p className="text-sm text-slate-500">Reading your file…</p>}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </div>

      {plan && file && <>
        <div className={card}>
          <h2 className="font-medium">Here’s what will happen</h2>
          <ul className="mt-2 space-y-1 text-sm">
            <li><b>{plan.add.length}</b> new {plan.add.length === 1 ? 'school' : 'schools'} to add</li>
            <li><b>{plan.newContacts.length}</b> new {plan.newContacts.length === 1 ? 'contact' : 'contacts'} for schools you already have</li>
            <li><b>{plan.fills.length}</b> empty {plan.fills.length === 1 ? 'field' : 'fields'} to fill in</li>
            <li><b>{plan.conflicts.length}</b> {plan.conflicts.length === 1 ? 'difference' : 'differences'} for you to decide</li>
            <li className="text-slate-500">{n(plan.unchanged, 'school')} already up to date</li>
          </ul>
        </div>

        {plan.conflicts.length > 0 && <div className={card}>
          <div className="flex flex-wrap items-center gap-2"><h2 className="font-medium">These are different in your file</h2>
            <button className="btn-quiet ml-auto" onClick={() => setUse(new Set())}>Keep all</button>
            <button className="btn-quiet" onClick={() => setUse(new Set(plan.conflicts.map(c => c.key)))}>Use file for all</button></div>
          <ul className="mt-2 max-h-96 divide-y divide-slate-100 overflow-y-auto">{plan.conflicts.map(c => (
            <li key={c.key} className="space-y-1 py-3 text-sm">
              <p className="font-medium">{c.school} <span className="font-normal text-slate-500">· {c.what}</span></p>
              {[false, true].map(fromFile => (
                <label key={String(fromFile)} className="flex items-baseline gap-2">
                  <input type="radio" className="!w-auto" name={c.key} checked={use.has(c.key) === fromFile} onChange={() => pick(c.key, fromFile)} />
                  <span className="w-20 shrink-0 text-slate-500">{fromFile ? 'Your file' : 'In the app'}</span>
                  <span className="min-w-0 break-words">{fromFile ? c.file : c.current}</span>
                </label>))}
            </li>))}</ul>
        </div>}

        {plan.fills.length > 0 && <details className={card}>
          <summary className="cursor-pointer text-sm font-medium">See what will be filled in ({plan.fills.length})</summary>
          <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto text-sm">{plan.fills.map((f, i) => <li key={i}>{f.school} · {f.what}: <b className="break-words">{f.value}</b></li>)}</ul>
        </details>}

        {plan.newContacts.length > 0 && <details className={card}>
          <summary className="cursor-pointer text-sm font-medium">See the new contacts ({plan.newContacts.length})</summary>
          <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto text-sm">{plan.newContacts.map((c, i) => <li key={i}>{c.school} · {Object.values(c.data).filter(Boolean).join(' · ')}</li>)}</ul>
        </details>}

        {plan.add.length > 0 && <div className={`${card} space-y-3`}>
          <label className="block text-sm font-medium">Who gets the {n(plan.add.length, 'new school')}?
            <select value={owner} onChange={e => setOwner(e.target.value)} className="mt-2">
              <option value="">Nobody yet (I’ll assign them later)</option>
              {team.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
          <details><summary className="cursor-pointer text-sm">See the new schools</summary>
            <ul className="mt-2 max-h-72 space-y-1 overflow-y-auto text-sm">{plan.add.map((a, i) => <li key={i}>{[a.data.name, a.data.city, a.data.country].filter(Boolean).join(' · ')}{a.data.opted_out && <span className="text-red-600"> · Do not call</span>}</li>)}</ul></details>
        </div>}

        {plan.problems.length > 0 && <div className={card}>
          <h2 className="text-sm font-medium text-amber-700">Check these rows ({plan.problems.length})</h2>
          <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto text-sm">{plan.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
        </div>}

        <div className="flex items-center gap-2">
          <button className="btn" disabled={busy || !changes} onClick={() => send(file, 'import')}>{busy ? 'Saving…' : 'Import'}</button>
          <button className="btn-quiet" disabled={busy} onClick={reset}>Cancel</button>
          {!changes && <span className="text-sm text-slate-500">{plan.conflicts.length ? 'Choose “Your file” on anything you want to change.' : 'There’s nothing new in this file.'}</span>}
        </div>
      </>}
    </div>
  );
}
