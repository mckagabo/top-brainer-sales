import Link from 'next/link';
import { userGet } from '@/lib/directus';
import { completeTask } from '../../actions';
type Task = { id: number; title: string; related_name: string | null; due_date: string | null; priority: string | null; status: string; institution: number | null };
export default async function Tasks() {
  const tasks = await userGet<Task[]>('/items/tasks?fields=id,title,related_name,due_date,priority,status,institution&filter[status][_nin]=Done,Cancelled&sort=due_date&limit=500');
  return (
    <div className="space-y-4">
      <div className="flex items-baseline gap-3"><h1 className="text-xl font-semibold">Open tasks</h1>
        <span className="text-sm text-slate-500">{tasks.length}</span></div>
      <ul className="space-y-2">{tasks.map(t => (
        <li key={t.id} className="card flex flex-wrap items-center gap-x-4 gap-y-2 !p-3 text-sm">
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
            <p className="font-medium">{t.institution ? <Link className="text-indigo-700 hover:underline" href={`/prospects/${t.institution}`}>{t.related_name}</Link> : t.related_name}</p>
            <p className="text-slate-600">{t.title}</p>
          </div>
          <span className="shrink-0 text-slate-500 max-sm:mr-auto">{t.due_date ?? 'No date'} · {t.priority}</span>
          <form action={completeTask}><input type="hidden" name="id" value={t.id} /><button className="btn-quiet max-sm:px-5 max-sm:py-2">Done</button></form>
        </li>))}</ul>
      {!tasks.length && <p className="text-sm text-slate-500">Nothing to do right now.</p>}
    </div>
  );
}
