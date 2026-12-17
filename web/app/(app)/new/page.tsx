import { currentUser } from '@/lib/directus';
import { isAdmin, people } from '@/lib/admin';
import { AddProspect } from '@/components/add-prospect';

export default async function New() {
  const user = await currentUser();
  const team = (await isAdmin(user.id)) ? (await people()).filter(u => u.active).map(u => ({ id: u.id, name: u.name })) : null;
  return <AddProspect team={team} me={user.id} />;
}
