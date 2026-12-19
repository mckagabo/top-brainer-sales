'use client';
import { startTransition, useActionState } from 'react';
import Link from 'next/link';
import { addProspect } from '@/app/add-actions';

export function AddProspect({ team, me }: { team: { id: string; name: string }[] | null; me: string }) {
  const [state, action, pending] = useActionState(addProspect, {});
  return (
    <form className="max-w-xl space-y-4 text-sm" onSubmit={e => {
      e.preventDefault(); // keeps what was typed if something needs fixing
      const data = new FormData(e.currentTarget);
      startTransition(() => action(data));
    }}>
      
      <h1 className="text-xl font-semibold">Add a prospect</h1>
      <div className="card space-y-3">
        <label className="block">School or organization<input name="name" placeholder="e.g. ABC Nursing College" autoFocus /></label>
        <label className="block">Where did you hear about them?<textarea name="notes" rows={3} placeholder="e.g. Saw on CBC that they are launching online nursing programs. Paste the link if you have one." /></label>
        <p className="text-xs text-slate-500">Only the name is required. Fill in the rest if you know it.</p>
        <label className="block">Website<input name="website" placeholder="abccollege.ca" /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">City<input name="city" /></label>
          <label className="block">Country<input name="country" list="countries" />
            <datalist id="countries"><option value="Canada" /><option value="United States" /></datalist></label>
        </div>
        <label className="block">Priority<select name="priority" defaultValue="Unscored"><option value="Unscored">Not sure yet</option><option>High</option><option>Medium</option><option>Low</option></select></label>
        {team && <label className="block">Give it to<select name="owner" defaultValue={me}><option value="">Nobody yet</option>
          {team.map(u => <option key={u.id} value={u.id}>{u.id === me ? `${u.name} (me)` : u.name}</option>)}</select></label>}
      </div>
      <div className="card space-y-3">
        <h2 className="font-medium">A person to contact <span className="font-normal text-slate-500">(if you know one)</span></h2>
        <div className="grid grid-cols-2 gap-2">
          <input name="contact" placeholder="Name" /><input name="role" placeholder="Role, e.g. Dean" />
          <input name="email" placeholder="Email" /><input name="phone" placeholder="Phone" />
        </div>
      </div>
      {state.error && <p className="text-red-600">{state.error}</p>}
      <div className="flex gap-2"><button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Add prospect'}</button>
        <Link href="/" className="btn-quiet">Cancel</Link></div>
    </form>
  );
}
