import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/directus';
import { isAdmin } from '@/lib/admin';
import { appMailSettings } from '@/lib/mail';
import { SenderSettings } from '@/components/sender-settings';

export default async function EmailSettings() {
  const user = await currentUser();
  if (!(await isAdmin(user.id))) redirect('/');
  const { saved, own } = await appMailSettings(user.id);
  return <SenderSettings key={saved?.address ?? 'none'} saved={saved} own={own} />;
}
