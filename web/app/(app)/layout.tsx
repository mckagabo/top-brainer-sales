import Link from 'next/link';
import { currentUser, userGet } from '@/lib/directus';
import { searcher } from '@/lib/prospecting';
import { logout } from '../actions';
import { Softphone } from '@/components/softphone';
import { ThemeSwitch } from '@/components/theme';
import { Logo } from '@/components/logo';
import { Heartbeat } from '@/components/presence';
import { NavMenu } from '@/components/nav-menu';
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
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-sm">
          <Link href="/" aria-label="TopBrainer Sales, home"><Logo /></Link>
          <NavMenu>
            <Link href="/dashboard" className="py-2.5 hover:text-indigo-600 md:py-0">Dashboard</Link>
            <Link href="/" className="py-2.5 hover:text-indigo-600 md:py-0">Prospects</Link>
            <Link href="/tasks" className="py-2.5 hover:text-indigo-600 md:py-0">Tasks{openTasks > 0 && ` (${openTasks})`}</Link>
            <Link href="/templates" className="py-2.5 hover:text-indigo-600 md:py-0">Templates</Link>
            <Link href="/email" className="py-2.5 hover:text-indigo-600 md:py-0">My email</Link>
            {canSearch && <Link href="/find" className="py-2.5 hover:text-indigo-600 md:py-0">Find prospects</Link>}
            {admin && <>
              <Link href="/team" className="py-2.5 hover:text-indigo-600 md:py-0">Team</Link>
              <Link href="/numbers" className="py-2.5 hover:text-indigo-600 md:py-0">Phone numbers</Link>
            </>}
            <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3 md:contents">
              <ThemeSwitch className="md:ml-auto" />
              <span className="text-slate-500">{user.first_name || user.email}</span>
              <form action={logout}><button className="btn-quiet">Sign out</button></form>
            </div>
          </NavMenu>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 pb-32">{children}</main>
    </Softphone>
  );
}
