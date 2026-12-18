import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/directus';
import { isAdmin } from '@/lib/admin';
import { languages } from '@/lib/languages';
import { ActionForm } from '@/components/action-form';

export default async function Languages() {
  if (!(await isAdmin((await currentUser()).id))) redirect('/');
  const all = await languages();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div><Link href="/team" className="text-sm text-slate-500 hover:underline">← Team</Link>
        <h1 className="mt-1 text-xl font-semibold">Languages for the assistant</h1>
        <p className="mt-1 text-sm text-slate-500">Agents choose one of these when the assistant writes an email, a call script or a LinkedIn message. The assistant can write any language it knows, so you can add what you need.</p></div>
      <section className="card space-y-2">
        <h2 className="font-medium">Always available</h2>
        <p className="flex flex-wrap gap-2 text-sm">{all.filter(l => !l.custom).map(l => <span key={l.code} className="rounded-full bg-slate-100 px-3 py-1">{l.name}</span>)}</p>
      </section>
      <section className="card space-y-3">
        <h2 className="font-medium">Add a language</h2>
        <ActionForm action="addLanguage" submit="Add language" className="space-y-3">
          <label className="block text-sm">Language<input name="name" placeholder="Swahili" maxLength={40} /></label>
          <label className="block text-sm">Which kind? <span className="text-slate-500">(optional, in a few words)</span>
            <input name="prompt" placeholder="Swahili as spoken in Kenya" maxLength={120} /></label>
          <p className="text-xs text-slate-500">Use the second box when it matters, for example the Traditional Chinese used in Taiwan, or the Spanish of Spain. Without it, the assistant uses the usual form of the language.</p>
        </ActionForm>
      </section>
      <section className="card space-y-3">
        <h2 className="font-medium">Languages you added</h2>
        {!all.some(l => l.custom) && <p className="text-sm text-slate-500">None yet.</p>}
        <ul className="divide-y divide-slate-100">{all.filter(l => l.custom).map(l => (
          <li key={l.code} className="flex flex-wrap items-center gap-3 py-2 text-sm">
            <span className="font-medium">{l.name}</span>{l.prompt !== l.name && <span className="text-slate-500">{l.prompt}</span>}
            <ActionForm action="removeLanguage" quiet submit="Remove" className="ml-auto" confirm={`Remove ${l.name}? Drafts already written stay as they are.`}>
              <input type="hidden" name="id" value={l.id} />
            </ActionForm>
          </li>))}</ul>
      </section>
    </div>
  );
}
