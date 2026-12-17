import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/directus';
import { isAdmin, people } from '@/lib/admin';
import { Importer } from '@/components/importer';

export default async function ImportPage() {
  if (!(await isAdmin((await currentUser()).id))) redirect('/');
  const team = (await people()).filter(u => u.active).map(u => ({ id: u.id, name: u.name }));
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div><Link href="/" className="text-sm text-slate-500 hover:underline">← Prospects</Link>
        <h1 className="mt-1 text-xl font-semibold">Upload prospects from Excel</h1>
        <p className="mt-1 text-sm text-slate-500">New schools are added and missing phone numbers or emails are filled in. Nothing is deleted, and you see everything before it is saved.</p></div>
      <Importer team={team} />
    </div>
  );
}
