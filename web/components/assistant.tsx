'use client';
import { useState, useTransition } from 'react';
import { generateDraft, saveDraft } from '@/app/assistant-actions';
import { Thinking } from './thinking';

const STEPS: Record<Kind, string[]> = {
  script: ['Reading what we know about them', 'Thinking about the opening', 'Writing the questions', 'Preparing answers to objections', 'Almost ready'],
  email: ['Reading what we know about them', 'Finding the right angle', 'Writing the email', 'Polishing it', 'Almost ready'],
  linkedin: ['Reading what we know about them', 'Writing a short message', 'Almost ready'],
};

type Kind = 'script' | 'email' | 'linkedin';
type Draft = { id: number; kind: Kind; language: string; subject: string | null; body: string };
type Contact = { id: number; label: string; email: string | null };
type Tpl = { id: number; name: string; kind: Kind };
const TABS: [Kind, string][] = [['script', 'Call script'], ['email', 'Email'], ['linkedin', 'LinkedIn']];

export function Assistant({ institution, drafts, contacts, blocked, canSend, templates, defaults, languages }: { languages: { code: string; name: string }[]; templates: Tpl[]; defaults: Partial<Record<Kind, number>>; canSend: boolean; institution: number; drafts: Draft[]; contacts: Contact[]; blocked: boolean }) {
  const [kind, setKind] = useState<Kind>('script');
  const [language, setLanguage] = useState('en');
  const [contact, setContact] = useState(contacts[0]?.id ?? 0);
  const [note, setNote] = useState('');
  const [chosen, setChosen] = useState<Partial<Record<Kind, number>>>(defaults);
  const options = templates.filter(t => t.kind === kind);
  const template = options.find(t => t.id === chosen[kind])?.id ?? 0;
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const draft = drafts.find(d => d.kind === kind);
  const label = kind === 'script' ? 'script' : kind === 'email' ? 'email' : 'message';
  return (
    <section className="card space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto text-base font-medium">Assistant</h2>
        {TABS.map(([k, t]) => <button key={k} type="button" disabled={pending} aria-pressed={k === kind}
          className={`whitespace-nowrap ${k === kind ? 'btn !py-1.5' : 'btn-quiet'}`} onClick={() => { setKind(k); setError(''); }}>{t}</button>)}
      </div>
      {blocked ? <p className="text-slate-500">This prospect asked not to be contacted.</p> : <>
        <div className="flex gap-2">
          {contacts.length > 0 && <select aria-label="Contact" value={contact} onChange={e => setContact(Number(e.target.value))}>
            {contacts.map(c => <option key={c.id} value={c.id}>For {c.label}</option>)}
            <option value={0}>No specific person</option></select>}
          <select aria-label="Language" value={language} onChange={e => setLanguage(e.target.value)} className="!w-48">
            {languages.map(l => <option key={l.code} value={l.code}>{l.name}</option>)}</select>
        </div>
        {options.length ? <select aria-label="Template" value={template} onChange={e => setChosen({ ...chosen, [kind]: Number(e.target.value) })}>
          <option value={0}>No template</option>
          {options.map(t => <option key={t.id} value={t.id}>Template: {t.name}</option>)}</select>
          : <p className="text-xs text-slate-500">Have your own way of writing these? <a className="text-indigo-700 hover:underline" href="/templates">Add a template</a></p>}
        <input value={note} onChange={e => setNote(e.target.value)} placeholder="Anything to mention? (optional)" />
        <button type="button" className={draft ? 'btn-quiet w-full' : 'btn w-full'} disabled={pending} onClick={() => start(async () => {
          setError('');
          const r = await generateDraft(institution, kind, language, contact || null, note, template || null);
          if (r.error) setError(r.error);
        })}>{pending ? `Writing the ${label}…` : draft ? `Write a new ${label}` : `Write the ${label}`}</button>
        {pending && <Thinking steps={STEPS[kind]} lines={5} />}
        {error && <p className="text-red-600">{error}</p>}
      </>}
      {draft && kind === 'email' && canSend ? <p className="border-t border-slate-100 pt-3 text-slate-600">The email is ready in <a className="text-indigo-700 hover:underline" href="#send-email">Send an email</a> below. Read it, change what you like, and click Send.</p>
        : draft && <Editor key={draft.id} institution={institution} draft={draft} to={contacts.find(c => c.id === contact)?.email ?? null} blocked={blocked} />}
    </section>
  );
}

function Editor({ institution, draft, to, blocked }: { institution: number; draft: Draft; to: string | null; blocked: boolean }) {
  const [subject, setSubject] = useState(draft.subject ?? '');
  const [body, setBody] = useState(draft.body);
  const [status, setStatus] = useState('');
  const [pending, start] = useTransition();
  const email = draft.kind === 'email';
  return (
    <div className="space-y-2 border-t border-slate-100 pt-3">
      {email && <label className="block">Subject<input dir="auto" value={subject} onChange={e => { setSubject(e.target.value); setStatus(''); }} /></label>}
      <textarea aria-label={email ? 'Email text' : draft.kind === 'linkedin' ? 'LinkedIn message' : 'Call script text'} dir="auto" rows={email ? 12 : draft.kind === 'linkedin' ? 6 : 18} value={body} onChange={e => { setBody(e.target.value); setStatus(''); }} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-quiet" disabled={pending} onClick={() => start(async () => {
          const r = await saveDraft(institution, draft.id, subject, body);
          setStatus(r.error ?? 'Saved');
        })}>Save changes</button>
        <button type="button" className="btn-quiet" onClick={() => navigator.clipboard.writeText(email ? `Subject: ${subject}\n\n${body}` : body).then(() => setStatus('Copied'), () => setStatus('Couldn’t copy'))}>Copy</button>
        {email && !blocked && <a className="btn-quiet" href={`mailto:${encodeURIComponent(to ?? '').replaceAll('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}>Open in mail app</a>}
        {status && <span className="text-slate-500">{status}</span>}
      </div>
    </div>
  );
}
