import { currentUser } from '@/lib/directus';
import { isAdmin, people } from '@/lib/admin';
import { defaultRows, visibleTemplates } from '@/lib/templates';
import { Templates } from '@/components/templates';

export default async function TemplatesPage() {
  const user = await currentUser();
  const admin = await isAdmin(user.id);
  const [templates, rows, team] = await Promise.all([visibleTemplates(user.id, admin), defaultRows(), admin ? people() : []]);
  const mine: Record<string, number> = {}, teams: Record<string, number> = {};
  for (const r of rows) if (r.user_id === user.id) mine[r.kind] = r.template; else if (r.user_id === 'team') teams[r.kind] = r.template;
  return <Templates me={user.id} admin={admin} templates={templates} mine={mine} teams={teams}
    people={team.filter(p => p.active).map(p => ({ id: p.id, name: p.name }))} />;
}
