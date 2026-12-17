import Link from 'next/link';
import { userGet } from '@/lib/directus';
import { STAGES } from '@/lib/constants';
import { currentUser } from '@/lib/directus';
import { isAdmin, people } from '@/lib/admin';
import { ActionForm } from '@/components/action-form';
type Row = { owner: string | null; id: number; name: string; country: string | null; region: string | null; stage: string | null; priority: string | null; next_follow_up: string | null; opted_out: boolean };
export default async function Prospects({ searchParams }: { searchParams: Promise<{ q?: string; stage?: string }> }) {
  const { q, stage } = await searchParams;
  const p = new URLSearchParams({ fields: 'id,owner,name,country,region,stage,priority,next_follow_up,opted_out', sort: 'name', limit: '500' });
  if (q) p.set('search', q);
  if (stage) p.set('filter[stage][_eq]', stage);
  const [rows, withPhone] = await Promise.all([
    userGet<Row[]>(`/items/institutions?${p}`),
    userGet<{ institution: number }[]>('/items/contacts?fields=institution&filter[phone][_nnull]=true&limit=-1'),
  ]);
  const phones = new Set(withPhone.map(c => c.institution));
  const admin = await isAdmin((await currentUser()).id);
  const team = admin ? await people() : [];
  const ownerName = new Map(team.map(u => [u.id, u.name]));
  return (
    <div className="space-y-4">
      <div className="flex items-baseline gap-3"><h1 className="text-xl font-semibold">Prospects</h1>
        <span className="text-sm text-slate-500">{rows.length} shown</span>
        <span className="ml-auto" />
        {admin && <><a href="/api/prospects/export" download className="btn-quiet self-center">Download Excel</a>
          <Link href="/prospects/import" className="btn-quiet self-center">Upload Excel</Link></>}
        <Link href="/new" className="btn-quiet self-center">+ Add a prospect</Link>
        <Link href="/next" prefetch={false} className="btn self-center">Give me my next prospect</Link></div>
      <form className="flex gap-2">
        <input name="q" placeholder="Search name, city, notes…" defaultValue={q} />
        <select name="stage" defaultValue={stage ?? ''} className="!w-56"><option value="">All stages</option>
          {STAGES.map(s => <option key={s}>{s}</option>)}</select>
        <button className="btn">Filter</button>
      </form>
      {admin && (
        <ActionForm id="assign" className="flex flex-wrap items-center gap-2 text-sm" submit="Assign" quiet>
          <span className="text-slate-500">Tick prospects, then give them to</span>
          <select name="to" defaultValue="" className="!w-52"><option value="" disabled>Choose a person…</option>
            {team.filter(u => u.active).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        </ActionForm>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-xs uppercase text-slate-500"><tr>
            {admin && <th className="px-3 py-2" />}{['Institution','Location', ...(admin ? ['Owner'] : []),'Stage','Priority','Follow-up','Phone'].map(h => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50">
              {admin && <td className="px-3 py-2"><input type="checkbox" form="assign" name="ids" value={r.id} aria-label={`Select ${r.name}`} className="!w-auto" /></td>}
              <td className="px-3 py-2"><Link className="font-medium text-indigo-700 hover:underline" href={`/prospects/${r.id}`}>{r.name}</Link></td>
              <td className="px-3 py-2">{[r.region, r.country].filter(Boolean).join(', ')}</td>
              {admin && <td className="px-3 py-2">{(r.owner && ownerName.get(r.owner)) || <span className="text-slate-400">Nobody</span>}</td>}
              <td className="px-3 py-2">{r.stage}</td><td className="px-3 py-2">{r.priority}</td>
              <td className="px-3 py-2">{r.next_follow_up}</td>
              <td className="px-3 py-2">{r.opted_out ? <span className="text-red-600">Do not call</span> : phones.has(r.id) ? 'Ready' : <span className="text-amber-700">Missing</span>}</td>
            </tr>))}</tbody>
        </table>
        {!rows.length && <p className="p-6 text-center text-sm text-slate-500">No prospects match.</p>}
      </div>
    </div>
  );
}
