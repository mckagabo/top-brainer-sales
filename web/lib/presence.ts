import 'server-only';
import { service } from '@/lib/directus';

const ONLINE_MS = 75_000; // the app checks in every 30 seconds, so this allows one missed check-in

export async function touch(userId: string) {
  const rows = await service<{ id: number }[]>('GET', `/items/presence?fields=id&filter[user_id][_eq]=${encodeURIComponent(userId)}&sort=id&limit=1`);
  const data = { user_id: userId, last_seen: new Date().toISOString() };
  if (rows[0]) await service('PATCH', `/items/presence/${rows[0].id}`, data); else await service('POST', '/items/presence', data);
}

function ago(ms: number) {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? 's' : ''} ago`;
}

/** For admins only: who has the app open, and when everyone else was last here. */
export async function presenceByUser() {
  const rows = await service<{ user_id: string; last_seen: string | null }[]>('GET', '/items/presence?fields=user_id,last_seen&limit=-1');
  const now = Date.now();
  return (userId: string) => {
    const times = rows.filter(r => r.user_id === userId && r.last_seen).map(r => Date.parse(r.last_seen!));
    if (!times.length) return { online: false, label: 'Not seen yet' };
    const gone = now - Math.max(...times);
    return gone < ONLINE_MS ? { online: true, label: 'Online now' } : { online: false, label: `Last seen ${ago(gone)}` };
  };
}
