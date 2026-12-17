'use server';
import { redirect } from 'next/navigation';
import { service } from '@/lib/directus';
import { hashToken } from '@/lib/admin';

export async function acceptInvite(_: { error?: string }, f: FormData): Promise<{ error?: string }> {
  const password = String(f.get('password') ?? '');
  if (password.length < 10) return { error: 'Use at least 10 characters.' };
  if (password !== String(f.get('confirm') ?? '')) return { error: 'The two passwords don’t match.' };
  const q = new URLSearchParams({ fields: 'id,user.id,user.status,user.role.name', 'filter[token_hash][_eq]': hashToken(String(f.get('token') ?? '')), 'filter[expires_at][_gt]': '$NOW' });
  const [invite] = await service<any[]>('GET', `/items/invites?${q}`);
  if (!invite?.user || !['invited', 'active'].includes(invite.user.status) || invite.user.role?.name !== 'Sales Agent')
    return { error: 'This link has expired or was already used. Ask your admin for a new one.' };
  await service('DELETE', `/items/invites/${invite.id}`);
  await service('PATCH', `/users/${invite.user.id}`, { password, status: 'active' });
  redirect('/login');
}
