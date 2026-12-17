import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser, userGet } from '@/lib/directus';

const STAGE = ['Draft ready', 'Qualified', 'Research'];
const PRIORITY = ['High', 'Medium', 'Low', 'Unscored'];
type Row = { id: number; stage: string; priority: string | null; opted_out: boolean | null };

export default async function Next({ searchParams }: { searchParams: Promise<{ skip?: string }> }) {
  const skip = ((await searchParams).skip ?? '').split(',').map(Number).filter(n => Number.isSafeInteger(n) && n > 0);
  const user = await currentUser();
  const rows = await userGet<Row[]>(`/items/institutions?fields=id,stage,priority,opted_out&filter[owner][_eq]=${user.id}&filter[stage][_in]=${encodeURIComponent(STAGE.join(','))}&sort=name&limit=-1`);
  const rank = (r: Row) => { const i = PRIORITY.indexOf(r.priority ?? 'Unscored'); return (i < 0 ? 3 : i) * 10 + STAGE.indexOf(r.stage); };
  const next = rows.filter(r => !r.opted_out && !skip.includes(r.id)).sort((a, b) => rank(a) - rank(b))[0];
  if (next) redirect(`/prospects/${next.id}?skip=${[...skip, next.id].join(',')}`);
  return (
    <div className="card space-y-3 text-sm">
      <h1 className="text-base font-medium">{skip.length ? 'That was the last one' : 'Nobody new to contact'}</h1>
      <p className="text-slate-500">{skip.length ? 'You skipped all the prospects waiting for a first contact.' : 'No prospects assigned to you are waiting for a first contact.'}</p>
      <div className="flex gap-2">{skip.length > 0 && <Link className="btn" href="/next">Start over</Link>}<Link className="btn-quiet" href="/">All prospects</Link></div>
    </div>
  );
}
