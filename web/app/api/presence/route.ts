import { currentUser } from '@/lib/directus';
import { touch } from '@/lib/presence';

export async function POST() {
  const user = await currentUser(); // redirects to the login page without a valid, active session
  await touch(user.id);
  return new Response(null, { status: 204 });
}
