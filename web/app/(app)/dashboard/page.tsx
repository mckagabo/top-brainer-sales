import Link from 'next/link';
import { currentUser } from '@/lib/directus';
import { PERIODS, addedStats, stats, templateStats, type Period, type TemplateResult } from '@/lib/stats';

function Results({ title, rows, tried, good }: { title: string; rows: TemplateResult[]; tried: string; good: string }) {
  return (
    <div><h3 className="mb-1 text-sm font-medium">{title}</h3>
      {rows.length ? <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="text-xs text-slate-500"><tr>{['Template', 'By', tried, good, 'Deals won'].map((h, i) =>
          <th key={i} className={`py-2 font-medium ${i > 1 ? 'px-2 text-right' : 'pr-2 text-left'}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr key={r.id} className="border-t border-slate-100">
          <td className="py-2.5 pr-2 font-medium">{r.name}</td><td className="py-2.5 pr-2 text-slate-500">{r.by}</td>
          <td className="px-2 py-2.5 text-right tabular-nums">{r.tried}</td>
          <td className="px-2 py-2.5 text-right tabular-nums">{r.good}{r.tried > 0 && <span className="ml-1 text-xs text-slate-500">({Math.round((r.good / r.tried) * 100)}%)</span>}</td>
          <td className="px-2 py-2.5 text-right font-semibold tabular-nums">{r.won}</td></tr>)}</tbody>
      </table></div> : <p className="text-sm text-slate-500">Nothing yet for this period.</p>}
    </div>
  );
}

const MEDALS = ['🥇', '🥈', '🥉'];

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const user = await currentUser();
  const q = (await searchParams).period ?? '';
  const period: Period = Object.hasOwn(PERIODS, q) ? (q as Period) : 'month';
  const [{ total, board, groups, deals }, templates, added] = await Promise.all([stats(period), templateStats(period), addedStats()]);
  const won = groups[3].count, max = Math.max(1, ...groups.flatMap(g => g.stages.map(s => s.count)));
  const tiles: [string, number][] = [['Prospects', deals], ['In conversation', groups[1].count], ['Closing', groups[2].count], ['Deals won', won]];
  const activity: [string, number][] = [['Calls logged', total.calls], ['Emails sent', total.emails], ['Replies received', total.replies], ['Demos booked', total.demos]];
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{tiles.map(([label, n]) => (
        <div key={label} className={`card ${label === 'Deals won' ? '!border-brand/40 !bg-brand/10' : ''}`}>
          <p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-3xl font-semibold tabular-nums">{n}</p></div>))}</div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <section className="card min-w-0 space-y-5 lg:col-span-2"><h2 className="font-medium">Deals by status</h2>
          {groups.map(g => <div key={g.title} className="space-y-2">
            <div className="flex justify-between text-sm font-medium"><span>{g.title}</span><span className="tabular-nums">{g.count}</span></div>
            {g.stages.map(s => <Link key={s.name} href={`/?stage=${encodeURIComponent(s.name)}`} className="grid grid-cols-[7rem_1fr_2rem] items-center sm:grid-cols-[9.5rem_1fr_2rem] gap-2 text-xs text-slate-500 hover:text-slate-900">
              <span>{s.name}</span>
              <span className="h-2 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-brand" style={{ width: s.count ? `${Math.max(3, (s.count / max) * 100)}%` : 0 }} /></span>
              <span className="text-right tabular-nums">{s.count}</span></Link>)}
          </div>)}
        </section>
        <div className="min-w-0 space-y-6 lg:col-span-3">
          <div className="flex flex-wrap items-center gap-2 text-sm"><span className="mr-auto font-medium">Team activity</span>
            {(Object.keys(PERIODS) as Period[]).map(p => <Link key={p} href={`/dashboard?period=${p}`} className={p === period ? 'btn !py-1.5' : 'btn-quiet'}>{PERIODS[p]}</Link>)}</div>
          <div className="grid grid-cols-2 gap-3">{activity.map(([label, n]) => (
            <div key={label} className="card"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{n}</p></div>))}</div>
          <section className="card"><h2 className="font-medium">Leaderboard</h2>
            <p className="mb-3 mt-1 text-xs text-slate-500">Ranked by deals won. Deals are all time; the other numbers are for {PERIODS[period].toLowerCase()}.</p>
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead className="text-xs text-slate-500"><tr>{['', 'Name', 'Won', 'Open', 'Calls', 'Emails', 'Replies', 'Demos'].map((h, i) =>
                <th key={i} className={`py-2 font-medium ${i > 1 ? 'px-2 text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
              <tbody>{board.map((p, i) => (
                <tr key={p.id} className={`border-t border-slate-100 ${p.id === user.id ? 'bg-brand/5' : ''}`}>
                  <td className="w-8 py-2.5">{p.won > 0 && MEDALS[i] ? MEDALS[i] : <span className="text-slate-400">{i + 1}</span>}</td>
                  <td className="py-2.5 font-medium">{p.name}{p.id === user.id && <span className="ml-2 text-xs font-normal text-slate-500">you</span>}</td>
                  {[p.won, p.open, p.calls, p.emails, p.replies, p.demos].map((n, j) => <td key={j} className={`px-2 py-2.5 text-right tabular-nums ${j === 0 ? 'font-semibold' : ''}`}>{n}</td>)}
                </tr>))}</tbody>
            </table></div>
          </section>
          <section className="card"><h2 className="font-medium">New prospects added</h2>
            <p className="mb-3 mt-1 text-xs text-slate-500">Schools each person found or added themselves, all time, and what became of them.</p>
            {added.length ? <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead className="text-xs text-slate-500"><tr>{['Name', 'Added', 'Contacted', 'Deals won'].map((h, i) =>
                <th key={h} className={`py-2 font-medium ${i ? 'px-2 text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
              <tbody>{added.map(a => <tr key={a.id} className="border-t border-slate-100">
                <td className="py-2.5 font-medium">{a.name}</td>
                {[a.added, a.contacted, a.won].map((n, j) => <td key={j} className="px-2 py-2.5 text-right tabular-nums">{n}</td>)}</tr>)}</tbody>
            </table></div> : <p className="text-sm text-slate-500">Nobody has added a school yet.</p>}
          </section>
          <section className="card space-y-5"><div><h2 className="font-medium">Templates that work</h2>
            <p className="mt-1 text-xs text-slate-500">Numbers are for {PERIODS[period].toLowerCase()}. A won deal counts, all time, for the last template used on that school. <Link className="text-indigo-700 hover:underline" href="/templates">See the templates</Link></p></div>
            <Results title="Emails" rows={templates.email} tried="Schools emailed" good="Replied" />
            <Results title="Call scripts" rows={templates.script} tried="Calls" good="Demos booked" />
          </section>
        </div>
      </div>
    </div>
  );
}
