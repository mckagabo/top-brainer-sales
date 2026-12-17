import Link from 'next/link';
import { currentUser, userGet } from '@/lib/directus';
import { searcher } from '@/lib/prospecting';
import { logout } from '../actions';
import { Softphone } from '@/components/softphone';
import { ThemeSwitch } from '@/components/theme';
import { Logo } from '@/components/logo';
import { Heartbeat } from '@/components/presence';
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const [{ admin, enabled: canSearch }, [open]] = await Promise.all([searcher(user.id),
    // same filter as the Tasks page, read as the signed-in user, so the two numbers agree
    userGet<{ count: string | number }[]>('/items/tasks?aggregate[count]=*&filter[status][_nin]=Done,Cancelled')]);
  const openTasks = Number(open?.count ?? 0);
  return (
    <Softphone>
      <Heartbeat />
      <header className="border-b border-slate-200 bg-surface">
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm">
          <Link href="/" aria-label="TopBrainer Sales, home"><Logo /></Link>
          <Link href="/dashboard" className="hover:text-indigo-600">Dashboard</Link>
          <Link href="/" className="hover:text-indigo-600">Prospects</Link>
          <Link href="/tasks" className="hover:text-indigo-600">Tasks{openTasks > 0 && ` (${openTasks})`}</Link>
          <Link href="/templates" className="hover:text-indigo-600">Templates</Link>
          <Link href="/email" className="hover:text-indigo-600">My email</Link>
          {canSearch && <Link href="/find" className="hover:text-indigo-600">Find prospects</Link>}
          {admin && <>
            <Link href="/team" className="hover:text-indigo-600">Team</Link>
            <Link href="/numbers" className="hover:text-indigo-600">Phone numbers</Link>
          </>}
          <ThemeSwitch className="ml-auto" />
          <span className="text-slate-500">{user.first_name || user.email}</span>
          <form action={logout}><button className="btn-quiet">Sign out</button></form>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 pb-32">{children}</main>
    </Softphone>
  );
}
