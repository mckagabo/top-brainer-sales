'use client';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { logOutcome, saveContact, setMainContact } from '@/app/actions';
import { OUTCOMES, STAGES } from '@/lib/constants';
import { usePhone } from './softphone';

type Contact = { id: number; name: string | null; role: string | null; email: string | null; phone: string | null; linkedin?: string | null; is_main?: boolean | null };
export function ContactRow({ institution, name, contact, blocked }: { institution: number; name: string; contact?: Contact; blocked: boolean }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(saveContact, {});
  const phone = usePhone();
  const [marking, setMarking] = useState(false);
  useEffect(() => { if (state.ok) setEditing(false); }, [state.ok]);
  if (editing) return (
    <form className="space-y-2 rounded-lg bg-slate-50 p-3" onSubmit={e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      startTransition(() => action(data));
    }}>
      <input type="hidden" name="institution" value={institution} /><input type="hidden" name="id" value={contact?.id ?? ''} />
      <div className="grid grid-cols-2 gap-2">
        <input name="name" placeholder="Name" defaultValue={contact?.name ?? ''} />
        <input name="role" placeholder="Role" defaultValue={contact?.role ?? ''} />
        <input name="phone" placeholder="Phone, e.g. 416 967 1111" defaultValue={contact?.phone ?? ''} />
        <input name="email" placeholder="Email" defaultValue={contact?.email ?? ''} />
      </div>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      <div className="flex gap-2"><button className="btn" disabled={pending}>Save</button>
        <button type="button" className="btn-quiet" onClick={() => setEditing(false)}>Cancel</button></div>
    </form>
  );
  if (!contact) return <button className="btn-quiet" onClick={() => setEditing(true)}>+ Add contact</button>;
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
        <p className="font-medium">{contact.name || contact.email || 'Unnamed contact'}
          {contact.is_main && <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs font-normal text-green-800">Main contact</span>}</p>
        <p className="break-words text-slate-500">{[contact.role, contact.phone || 'No phone number', contact.name && contact.email].filter(Boolean).join(' · ')}</p>
        {!contact.is_main && contact.email && <button type="button" className="text-xs text-indigo-700 hover:underline disabled:opacity-40" disabled={marking}
          onClick={async () => { setMarking(true); try { const r = await setMainContact(institution, contact.id); if (r.error) alert(r.error); } finally { setMarking(false); } }}>Make main contact</button>}
      </div>
      <div className="flex w-full gap-2 sm:w-auto">
      {contact.linkedin && /^https:\/\//.test(contact.linkedin) && <a className="btn-quiet max-sm:flex-1 max-sm:py-2.5 max-sm:text-center" href={contact.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>}
      <button className="btn-quiet max-sm:flex-1 max-sm:py-2.5" onClick={() => setEditing(true)}>{contact.phone ? 'Edit' : 'Add phone'}</button>
      {contact.phone && <button className="btn max-sm:flex-1 max-sm:py-2.5" disabled={blocked || !phone.ready || phone.busy}
        title={blocked ? 'Do not call' : phone.ready ? '' : phone.message}
        onClick={() => phone.call(institution, contact.id, contact.name || name)}>Call</button>}
      </div>
    </div>
  );
}

export function OutcomeForm({ institution, stage, templates, used }: { institution: number; stage: string; templates: { id: number; name: string }[]; used: number }) {
  const [state, action, pending] = useActionState(logOutcome, {});
  const { last } = usePhone();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state.ok]);
  return (
    <form ref={ref} className="space-y-3 text-sm" onSubmit={e => {
      e.preventDefault(); // keeps what the agent typed if validation fails
      const data = new FormData(e.currentTarget);
      startTransition(() => action(data));
    }}>
      <input type="hidden" name="institution" value={institution} />
      <input type="hidden" name="duration" value={last?.institution === institution ? last.seconds : ''} />
      <input type="hidden" name="direction" value={last?.institution === institution ? last.direction : 'Outbound'} />
      <label className="block">What happened?<select name="outcome" defaultValue=""><option value="" disabled>Choose…</option>
        {OUTCOMES.map(o => <option key={o}>{o}</option>)}</select></label>
      {templates.length > 0 && <label className="block">Which template did you use?<select key={used} name="template" defaultValue={used || ''}>
        <option value="">None</option>{templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
      <label className="block">Notes<textarea name="summary" rows={3} placeholder="What they said" /></label>
      <label className="block">Stage<select name="stage" defaultValue=""><option value="">Keep “{stage}”</option>
        {STAGES.map(s => <option key={s}>{s}</option>)}</select></label>
      <label className="block">Next action<input name="next_action" placeholder="e.g. Demo with the dean" /></label>
      <label className="block">Follow up on<input name="next_follow_up" type="date" /></label>
      {state.error && <p className="text-red-600">{state.error}</p>}
      {state.ok && !state.error && <p className="text-green-700">Saved.</p>}
      <button className="btn w-full" disabled={pending}>{pending ? 'Saving…' : 'Save outcome'}</button>
    </form>
  );
}
