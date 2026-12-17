import { redirect } from 'next/navigation';
import { currentUser, service } from '@/lib/directus';
import { isAdmin, people } from '@/lib/admin';
import { availableNumbers, ownedNumbers, syncNumbers, voiceUrl, type TwilioNumber } from '@/lib/twilio-api';
import { ActionForm } from '@/components/action-form';

export default async function Numbers({ searchParams }: { searchParams: Promise<{ country?: string; area?: string }> }) {
  if (!(await isAdmin((await currentUser()).id))) redirect('/');
  const sp = await searchParams;
  let owned: TwilioNumber[] | null = null, problem = '';
  try { await syncNumbers(); owned = await ownedNumbers(); }
  catch (e) { problem = `Couldn’t reach Twilio. ${(e as Error).message}`; }
  const [team, rows] = await Promise.all([
    people(),
    service<{ id: number; e164: string; twilio_sid: string; assigned_to: string | null }[]>('GET', '/items/phone_numbers?sort=id&limit=-1'),
  ]);
  const active = team.filter(u => u.active);
  const country = sp.country === 'US' ? 'US' : 'CA';
  const area = /^\d{3}$/.test(sp.area ?? '') ? sp.area! : '';
  let found: Awaited<ReturnType<typeof availableNumbers>> | null = null, searchError = '';
  if (sp.country) try { found = await availableNumbers(country, area); } catch (e) { searchError = (e as Error).message; }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Phone numbers</h1>
      {problem && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">{problem}</p>}
      <p className="text-sm text-slate-600">An agent calls out from the number assigned to them. When a known prospect calls back, it rings the person who owns that prospect. An unknown caller rings whoever has the number they dialed.</p>
      <ul className="space-y-3">{rows.map(n => {
        const t = owned?.find(o => o.sid === n.twilio_sid);
        return (
          <li key={`${n.id}-${n.assigned_to}`} className="card space-y-3 !p-4 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium">{n.e164}</span>
              {owned && (!t ? <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800">No longer in your Twilio account</span>
                : t.voice_url === voiceUrl() ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">Calls come to the app</span>
                : <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Calls don’t come to the app</span>)}
            </div>
            <ActionForm action="allocate" quiet submit="Save" className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="number" value={n.id} />
              <label className="flex items-center gap-2">Assigned to
                <select name="to" className="!w-52" defaultValue={n.assigned_to ?? ''}><option value="">Nobody</option>
                  {active.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
            </ActionForm>
            {t && t.voice_url !== voiceUrl() && (
              <ActionForm action="connect" quiet submit="Send its calls to the app" className="flex flex-wrap items-center gap-2"
                confirm={`This replaces what Twilio does today when someone calls ${n.e164}${t.voice_url ? ` (currently ${t.voice_url})` : ''}. Continue?`}>
                <input type="hidden" name="sid" value={n.twilio_sid} />
              </ActionForm>
            )}
          </li>
        );
      })}</ul>
      {!rows.length && !problem && <p className="text-sm text-slate-500">No numbers yet. Buy one below.</p>}

      <section className="card space-y-4">
        <h2 className="font-medium">Get a new number</h2>
        <form className="flex flex-wrap items-center gap-2 text-sm">
          <select name="country" className="!w-36" defaultValue={country}><option value="CA">Canada</option><option value="US">USA</option></select>
          <input name="area" className="!w-56" placeholder="Area code, e.g. 416 (optional)" defaultValue={area} maxLength={3} />
          <button className="btn-quiet">Search</button>
        </form>
        {searchError && <p className="text-sm text-red-600">{searchError}</p>}
        {found && !found.length && <p className="text-sm text-slate-500">No numbers available there right now. Try another area code.</p>}
        <ul className="divide-y divide-slate-100 text-sm">{found?.map(a => (
          <li key={a.phone_number} className="py-2">
            <details>
              <summary className="cursor-pointer"><span className="font-medium">{a.phone_number}</span> <span className="text-slate-500">{[a.locality, a.region].filter(Boolean).join(', ')}</span></summary>
              <ActionForm action="buy" submit={`Buy ${a.phone_number}`} className="mt-3 max-w-md space-y-3">
                <input type="hidden" name="e164" value={a.phone_number} />
                <label className="block">Assign it to
                  <select name="to" defaultValue=""><option value="">Nobody for now</option>{active.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
                <label className="flex items-start gap-2"><input type="checkbox" name="agree" value="yes" className="!w-auto mt-1" />
                  <span>I understand Twilio will charge my account now, and every month until I release the number. <a className="text-indigo-700 underline" target="_blank" rel="noreferrer" href={`https://www.twilio.com/en-us/voice/pricing/${country.toLowerCase()}`}>See Twilio’s prices</a></span></label>
              </ActionForm>
            </details>
          </li>))}</ul>
      </section>
    </div>
  );
}
