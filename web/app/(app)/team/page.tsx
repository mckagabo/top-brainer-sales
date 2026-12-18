import { redirect } from 'next/navigation';
import { currentUser, service } from '@/lib/directus';
import { isAdmin, people } from '@/lib/admin';
import { ActionForm } from '@/components/action-form';
import { accessByUser } from '@/lib/prospecting';
import { presenceByUser } from '@/lib/presence';
import { LiveRefresh } from '@/components/presence';

const badge: Record<string, [string, string]> = {
  active: ['Active', 'bg-green-100 text-green-800'],
  invited: ['Invite sent', 'bg-amber-100 text-amber-800'],
  suspended: ['Removed', 'bg-slate-100 text-slate-500'],
};

export default async function Team() {
  if (!(await isAdmin((await currentUser()).id))) redirect('/');
  const [presence, access, team, inst, tasks, numbers] = await Promise.all([
    presenceByUser(),
    accessByUser(),
    people(),
    service<any[]>('GET', '/items/institutions?fields=owner&limit=-1'),
    service<any[]>('GET', '/items/tasks?fields=owner&filter[status][_nin]=Done,Cancelled&limit=-1'),
    service<any[]>('GET', '/items/phone_numbers?fields=e164,assigned_to&limit=-1'),
  ]);
  const count = (rows: any[], id: string) => rows.filter(r => r.owner === id).length;
  const active = team.filter(u => u.active);
  const online = active.filter(u => !u.admin && presence(u.id).online);
  return (
    <div className="space-y-6">
      <LiveRefresh />
      <div className="flex flex-wrap items-center gap-3"><h1 className="text-xl font-semibold">Team</h1>
        <span className="mr-auto flex items-center gap-2 text-sm text-slate-500">
          <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${online.length ? 'bg-brand motion-safe:animate-pulse' : 'bg-slate-300'}`} />
          {online.length ? `${online.length} agent${online.length > 1 ? 's' : ''} online: ${online.map(u => u.name).join(', ')}` : 'No agents online right now'}</span>
        <a className="btn-quiet" href="/team/languages">Languages</a>
        <a className="btn-quiet" href="/team/email">Email settings</a></div>
      <section className="card">
        <h2 className="mb-3 font-medium">Add an agent</h2>
        <ActionForm action="invite" submit="Add agent" className="flex flex-wrap items-center gap-2">
          <input name="name" placeholder="Name" className="!w-52" />
          <input name="email" placeholder="Email" className="!w-72" />
        </ActionForm>
      </section>
      <ul className="space-y-3">{team.map(u => {
        const mine = numbers.filter(n => n.assigned_to === u.id).map(n => n.e164);
        const [label, color] = badge[u.status] ?? [u.status, 'bg-slate-100'];
        return (
          <li key={u.id} className="card space-y-3 !p-4 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <div className="min-w-0 flex-1">
                <p><span className="font-medium">{u.name}</span> <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${color}`}>{u.admin ? 'Admin' : label}</span></p>
                <p className="text-slate-500">{u.email}</p>
                {u.active && (() => { const s = presence(u.id); return (
                  <p className={`mt-1 flex items-center gap-2 text-xs ${s.online ? 'text-green-700' : 'text-slate-500'}`}>
                    <span aria-hidden className="relative flex h-2.5 w-2.5">
                      {s.online && <span className="absolute inline-flex h-full w-full rounded-full bg-brand opacity-60 motion-safe:animate-ping" />}
                      <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${s.online ? 'bg-brand' : 'bg-slate-300'}`} /></span>
                    {s.label}</p>); })()}
              </div>
              <p className="text-slate-600">{count(inst, u.id)} prospects · {count(tasks, u.id)} open tasks · {mine.length ? mine.join(', ') : 'no phone number'}</p>
            </div>
            {!u.admin && u.status !== 'suspended' && (() => { const a = access(u.id); return (
              <ActionForm key={`${a.enabled}-${a.daily}-${a.cap}`} action="search" quiet submit="Save" className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-slate-200 p-3">
                <input type="hidden" name="user" value={u.id} />
                <label className="flex cursor-pointer items-center gap-2.5 font-medium">
                  <input type="checkbox" name="enabled" role="switch" defaultChecked={a.enabled} className="peer sr-only" />
                  <span aria-hidden className="relative h-6 w-10 shrink-0 rounded-full bg-slate-200 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-brand/50" />
                  Can search for prospects</label>
                <label className="flex items-center gap-2 text-slate-600">Searches a day<input name="daily" type="number" min={1} max={500} defaultValue={a.daily} className="!w-20" /></label>
                <label className="flex items-center gap-2 text-slate-600">Max uncontacted schools<input name="cap" type="number" min={1} max={5000} defaultValue={a.cap} className="!w-24" /></label>
              </ActionForm>); })()}
            {!u.admin && (
              <div className="flex flex-wrap items-start gap-3">
                <ActionForm action="link" quiet className="flex flex-1 flex-wrap items-center gap-2" submit={u.status === 'suspended' ? 'Restore' : u.active ? 'Password reset link' : 'New invite link'}>
                  <input type="hidden" name="user" value={u.id} />
                </ActionForm>
                {u.status !== 'suspended' && <details className="rounded-md border border-slate-200 px-3 py-1.5">
                  <summary className="cursor-pointer text-red-700">Remove {u.name}</summary>
                  <ActionForm action="remove" danger submit={`Remove ${u.name}`} className="mt-3 w-72 space-y-3 pb-1">
                    <input type="hidden" name="user" value={u.id} />
                    <p className="text-slate-600">They lose access right away. Their call history is kept.</p>
                    <label className="block">Give their prospects and open tasks to
                      <select name="to" defaultValue={active.find(a => a.admin)?.id}>{active.filter(a => a.id !== u.id).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
                    <label className="block">Give their phone numbers to
                      <select name="numbers_to" defaultValue=""><option value="">Nobody for now</option>{active.filter(a => a.id !== u.id).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
                  </ActionForm>
                </details>}
              </div>
            )}
          </li>
        );
      })}</ul>
    </div>
  );
}
