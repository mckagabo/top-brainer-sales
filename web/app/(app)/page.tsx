import Link from 'next/link';
import { userGet } from '@/lib/directus';
import { STAGES } from '@/lib/constants';
import { currentUser } from '@/lib/directus';
import { isAdmin, people } from '@/lib/admin';
import { ActionForm } from '@/components/action-form';
import { SelectAll, TickedCount } from '@/components/select-all';
const SIZES = [50, 100, 250, 500, 1000];
type Row = { owner: string | null; id: number; name: string; country: string | null; region: string | null; stage: string | null; priority: string | null; next_follow_up: string | null; opted_out: boolean };
export default async function Prospects({ searchParams }: { searchParams: Promise<{ q?: string; stage?: string; owner?: string; size?: string; page?: string }> }) {
  const { q, stage, owner, size: sizeParam, page: pageParam } = await searchParams;
  const admin = await isAdmin((await currentUser()).id);
  const team = admin ? await people() : [];
  const size = SIZES.includes(Number(sizeParam)) ? Number(sizeParam) : 500;
  const f = new URLSearchParams();
  if (q) f.set('search', q);
  if (stage) f.set('filter[stage][_eq]', stage);
  if (admin && owner === 'nobody') f.set('filter[owner][_null]', 'true');
  else if (admin && owner && team.some(u => u.id === owner)) f.set('filter[owner][_eq]', owner);
  const total = Number((await userGet<{ count: { id: string | number } }[]>(`/items/institutions?aggregate[count]=id&${f}`))[0]?.count?.id ?? 0);
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(pageParam)) || 1));
  const p = new URLSearchParams(f);
  p.set('fields', 'id,owner,name,country,region,stage,priority,next_follow_up,opted_out'); p.set('sort', 'name,id'); p.set('limit', String(size)); p.set('offset', String((page - 1) * size));
  const link = (n: number) => { const u = new URLSearchParams(); if (q) u.set('q', q); if (stage) u.set('stage', stage); if (owner) u.set('owner', owner); if (size !== 500) u.set('size', String(size)); if (n > 1) u.set('page', String(n)); return `/?${u}`; };
  const [rows, withPhone] = await Promise.all([
    userGet<Row[]>(`/items/institutions?${p}`),
    userGet<{ institution: number }[]>('/items/contacts?fields=institution&filter[phone][_nnull]=true&limit=-1'),
  ]);
  const phones = new Set(withPhone.map(c => c.institution));
  const ownerName = new Map(team.map(u => [u.id, u.name]));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><h1 className="text-xl font-semibold">Prospects</h1>
        <span className="text-sm text-slate-500">{pages > 1 ? `${(page - 1) * size + 1}–${(page - 1) * size + rows.length} of ${total}` : `${total} shown`}</span>
        <span className="ml-auto max-sm:hidden" />
        {admin && <><a href="/api/prospects/export" download className="btn-quiet self-center">Download Excel</a>
          <Link href="/prospects/import" className="btn-quiet self-center">Upload Excel</Link></>}
        <Link href="/new" className="btn-quiet self-center">+ Add a prospect</Link>
        <Link href="/next" prefetch={false} className="btn self-center max-sm:w-full max-sm:py-3 max-sm:text-center">Give me my next prospect</Link></div>
      <form className="flex flex-wrap gap-2">
        <input name="q" placeholder="Search name, city, notes…" defaultValue={q} className="sm:min-w-56 sm:flex-1 sm:!w-auto" />
        <select name="stage" defaultValue={stage ?? ''} className="!w-[calc(50%-0.25rem)] sm:!w-56"><option value="">All stages</option>
          {STAGES.map(s => <option key={s}>{s}</option>)}</select>
        {admin && <select name="owner" defaultValue={owner ?? ''} className="!w-[calc(50%-0.25rem)] sm:!w-48" aria-label="Owner"><option value="">Anyone</option><option value="nobody">Nobody (unassigned)</option>
          {team.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
        <select name="size" defaultValue={String(size)} className="!w-[calc(50%-0.25rem)] sm:!w-36" aria-label="Per page">{SIZES.map(n => <option key={n} value={n}>{n} per page</option>)}</select>
        <button className="btn max-sm:w-[calc(50%-0.25rem)]">Filter</button>
      </form>
      {admin && (
        <ActionForm id="assign" className="flex flex-wrap items-center gap-2 text-sm" submit="Assign" quiet>
          <span className="w-full text-slate-500 sm:w-auto">Tick prospects (the top box ticks all {rows.length} on this page), then give them to</span>
          <select name="to" defaultValue="" className="sm:!w-52"><option value="" disabled>Choose a person…</option>
            {team.filter(u => u.active).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
          <TickedCount />
        </ActionForm>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface">
        {admin && <label className="flex items-center gap-2 border-b border-slate-100 bg-slate-100 px-3 py-2 text-xs uppercase text-slate-500 md:hidden"><SelectAll /> Select all on this page</label>}
        <table className="block w-full text-left text-sm md:table">
          <thead className="hidden bg-slate-100 text-xs uppercase text-slate-500 md:table-header-group"><tr>
            {admin && <th className="px-3 py-2"><SelectAll /></th>}{['Institution','Location', ...(admin ? ['Owner'] : []),'Stage','Priority','Follow-up','Phone'].map(h => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody className="block md:table-row-group">{rows.map(r => {
            // on a phone each row becomes a small card: name on top, then the details in two columns
            const lab = 'max-md:before:mr-1 max-md:before:text-slate-400 max-md:before:content-[attr(data-label)] max-md:empty:hidden';
            const wide = `max-md:col-span-2 ${admin ? 'max-md:col-start-2' : ''}`;
            return (
            <tr key={r.id} className={`grid ${admin ? 'grid-cols-[2rem_1fr_1fr]' : 'grid-cols-2'} items-center gap-x-3 gap-y-0.5 border-t border-slate-100 px-3 py-3 first:border-t-0 hover:bg-slate-50 md:table-row md:p-0 md:first:border-t`}>
              {admin && <td className="self-start px-1 py-1 max-md:row-span-5 md:table-cell md:px-3 md:py-2"><input type="checkbox" form="assign" name="ids" value={r.id} aria-label={`Select ${r.name}`} className="!h-5 !w-5 md:!h-auto md:!w-auto" /></td>}
              <td className={`${wide} md:table-cell md:px-3 md:py-2`}><Link className="text-base font-medium text-indigo-700 hover:underline md:text-sm" href={`/prospects/${r.id}`}>{r.name}</Link></td>
              <td className={`${wide} text-slate-500 max-md:empty:hidden md:table-cell md:px-3 md:py-2 md:text-inherit`}>{[r.region, r.country].filter(Boolean).join(', ')}</td>
              {admin && <td data-label="Owner:" className={`${lab} md:table-cell md:px-3 md:py-2`}>{(r.owner && ownerName.get(r.owner)) || <span className="text-slate-400">Nobody</span>}</td>}
              <td data-label="Stage:" className={`${lab} md:table-cell md:px-3 md:py-2`}>{r.stage}</td>
              <td data-label="Priority:" className={`${lab} md:table-cell md:px-3 md:py-2`}>{r.priority}</td>
              <td data-label="Follow-up:" className={`${lab} md:table-cell md:px-3 md:py-2`}>{r.next_follow_up}</td>
              <td data-label="Phone:" className={`${lab} md:table-cell md:px-3 md:py-2`}>{r.opted_out ? <span className="text-red-600">Do not call</span> : phones.has(r.id) ? 'Ready' : <span className="text-amber-700">Missing</span>}</td>
            </tr>);})}</tbody>
        </table>
        {!rows.length && <p className="p-6 text-center text-sm text-slate-500">No prospects match.</p>}
        {pages > 1 && <nav className="flex items-center justify-between gap-3 border-t border-slate-100 p-3 text-sm" aria-label="Pages">
          {page > 1 ? <Link className="btn-quiet" href={link(page - 1)}>← Previous</Link> : <span />}
          <span className="text-slate-500">Page {page} of {pages} · {total} prospects</span>
          {page < pages ? <Link className="btn-quiet" href={link(page + 1)}>Next →</Link> : <span />}</nav>}
      </div>
    </div>
  );
}
