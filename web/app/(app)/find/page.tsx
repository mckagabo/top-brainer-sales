import { redirect } from 'next/navigation';
import { currentUser, service } from '@/lib/directus';
import { people } from '@/lib/admin';
import { Finder } from '@/components/finder';
import { ALL_COUNTRIES, BUILT_IN, searchCountries } from '@/lib/countries';
import { knownSchools, sameSchool, searcher, searchesToday, untouched } from '@/lib/prospecting';

export default async function Find() {
  const user = await currentUser();
  const who = await searcher(user.id);
  if (!who.enabled) redirect('/');
  const mine = who.admin
    ? `filter[_or][0][user_id][_eq]=${user.id}&filter[_or][1][user_id][_null]=true`
    : `filter[user_id][_eq]=${user.id}`;
  const [countries, rows, team, known, used, waiting] = await Promise.all([
    searchCountries(),
    service<any[]>('GET', `/items/candidates?fields=id,name,address,phone,website,fit,why&filter[status][_eq]=new&${mine}&sort=-id&limit=200`),
    people(), knownSchools(),
    who.admin ? 0 : searchesToday(user.id), who.admin ? 0 : untouched(user.id),
  ]);
  const marked = rows.map(r => {
    const hit = known.find(k => sameSchool(k, r));
    const owner = hit?.owner ? team.find(u => u.id === hit.owner)?.name : null;
    return { ...r, taken: hit ? (owner ? `Already with ${owner}` : 'Already in the company’s list') : null };
  });
  return <Finder rows={marked} names={ALL_COUNTRIES} countries={countries} builtIn={BUILT_IN} all={who.admin ? ALL_COUNTRIES : []}
    team={who.admin ? team.filter(u => u.active).map(u => ({ id: u.id, name: u.name })) : []}
    limits={who.admin ? null : { used, daily: who.daily, waiting, cap: who.cap }} />;
}
