'use client';
import { useState, useTransition } from 'react';
import { removeTemplate, saveTemplate, setDefault, shareTemplate } from '@/app/template-actions';

type Kind = 'script' | 'email' | 'linkedin';
type T = { id: number; name: string; kind: Kind; mode: 'exact' | 'inspired'; body: string; owner: string | null; shared: boolean };
type Person = { id: string; name: string };
const TABS: [Kind, string][] = [['email', 'Email'], ['script', 'Call script'], ['linkedin', 'LinkedIn']];
const badge = 'rounded-full px-2 py-0.5 text-xs';

export function Templates({ me, admin, templates, mine, teams, people }: { me: string; admin: boolean; templates: T[]; mine: Record<string, number>; teams: Record<string, number>; people: Person[] }) {
  const [kind, setKind] = useState<Kind>('email');
  const [editing, setEditing] = useState<T | 'new' | null>(null);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const act = (work: () => Promise<{ error?: string }>) => start(async () => { setError(''); const r = await work(); if (r.error) setError(r.error); });
  const list = templates.filter(t => t.kind === kind);
  const link = 'text-xs text-indigo-700 hover:underline disabled:opacity-40';
  return (
    <div className="max-w-3xl space-y-5">
      <div><h1 className="text-xl font-semibold">Templates</h1>
        <p className="mt-1 text-sm text-slate-500">When the assistant writes for you, it can follow one of these. The Dashboard shows which ones work best.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        {TABS.map(([k, label]) => <button key={k} type="button" aria-pressed={k === kind} className={k === kind ? 'btn !py-1.5' : 'btn-quiet'} onClick={() => { setKind(k); setEditing(null); setError(''); }}>{label}</button>)}
        {!editing && <button type="button" className="btn ml-auto !py-1.5" onClick={() => { setEditing('new'); setError(''); }}>+ New template</button>}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {editing && <Form key={editing === 'new' ? 'new' : editing.id} kind={kind} admin={admin} me={me} people={people}
        template={editing === 'new' ? null : editing} close={() => setEditing(null)} />}
      {!list.length && !editing && <p className="card text-sm text-slate-500">No templates here yet. Click “New template” and paste one in.</p>}
      {list.map(t => {
        const canEdit = admin || (!t.shared && t.owner === me), usable = t.shared || t.owner === me;
        const owner = t.owner === me ? 'you' : people.find(p => p.id === t.owner)?.name;
        return (
          <article key={t.id} data-template={t.id} className="card space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-medium">{t.name}</h2>
              <span className={`${badge} bg-slate-100 text-slate-600`}>{t.shared ? 'Whole team' : t.owner === me ? 'Only you' : `For ${owner ?? 'someone else'}`}</span>
              <span className={`${badge} bg-slate-100 text-slate-600`}>{t.mode === 'exact' ? 'Word for word' : 'As inspiration'}</span>
              {mine[kind] === t.id && <span className={`${badge} bg-green-100 text-green-800`}>Your default</span>}
              {teams[kind] === t.id && t.shared && <span className={`${badge} bg-green-100 text-green-800`}>Team default</span>}
            </div>
            <details><summary className="cursor-pointer text-slate-500">Read it</summary>
              <p className="mt-2 whitespace-pre-wrap break-words">{t.body}</p></details>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {usable && <button type="button" className={link} disabled={pending} onClick={() => act(() => setDefault(kind, t.id, mine[kind] !== t.id, false))}>{mine[kind] === t.id ? 'Stop using by default' : 'Use as my default'}</button>}
              {admin && t.shared && <button type="button" className={link} disabled={pending} onClick={() => act(() => setDefault(kind, t.id, teams[kind] !== t.id, true))}>{teams[kind] === t.id ? 'Remove as team default' : 'Make team default'}</button>}
              {admin && !t.shared && <button type="button" className={link} disabled={pending} onClick={() => act(() => shareTemplate(t.id))}>Give to the whole team</button>}
              {canEdit && <button type="button" className={link} disabled={pending} onClick={() => { setEditing(t); setError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</button>}
              {canEdit && <button type="button" className={link} disabled={pending} onClick={() => { if (confirm(`Remove “${t.name}”? Its results stay on the Dashboard.`)) act(() => removeTemplate(t.id)); }}>Remove</button>}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Form({ kind, admin, me, people, template, close }: { kind: Kind; admin: boolean; me: string; people: Person[]; template: T | null; close: () => void }) {
  const [name, setName] = useState(template?.name ?? '');
  const [body, setBody] = useState(template?.body ?? '');
  const [mode, setMode] = useState<string>(template?.mode ?? 'inspired');
  const [assign, setAssign] = useState(!template ? 'team' : template.shared ? 'team' : template.owner ?? 'team');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  return (
    <form className="card space-y-3 text-sm" onSubmit={e => { e.preventDefault(); start(async () => {
      setError('');
      const r = await saveTemplate({ id: template?.id, name, kind, mode, body, assign });
      if (r.error) setError(r.error); else close();
    }); }}>
      <h2 className="text-base font-medium">{template ? 'Edit template' : `New ${TABS.find(x => x[0] === kind)![1].toLowerCase().replace('linkedin', 'LinkedIn')} template`}</h2>
      <label className="block">Name<input value={name} onChange={e => setName(e.target.value)} placeholder="For example: First contact, Follow-up, After a demo" /></label>
      <label className="block">Template<textarea rows={12} value={body} onChange={e => setBody(e.target.value)} placeholder={kind === 'email' ? 'Subject: An idea for [School]\n\nHi [Name],\n\n…' : kind === 'script' ? 'Hi [Name], this is … from TopBrainer. …' : 'Hi [Name], I saw what [School] is doing with …'} /></label>
      <label className="block">How should the assistant use it?<select value={mode} onChange={e => setMode(e.target.value)}>
        <option value="inspired">As inspiration: same style and structure, adapted to each school</option>
        <option value="exact">Word for word: only fill in things like [Name] and [School]</option></select></label>
      {admin && <label className="block">Who is it for?<select value={assign} onChange={e => setAssign(e.target.value)}>
        <option value="team">The whole team</option>
        {people.map(p => <option key={p.id} value={p.id}>{p.id === me ? `Only me (${p.name})` : p.name}</option>)}</select></label>}
      {!admin && <p className="text-slate-500">Only you and the admin will see it. The admin can give it to the whole team.</p>}
      {error && <p className="text-red-600">{error}</p>}
      <div className="flex gap-2"><button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Save template'}</button>
        <button type="button" className="btn-quiet" disabled={pending} onClick={close}>Cancel</button></div>
    </form>
  );
}
