'use client';
import { startTransition, useActionState, use } from 'react';
import { acceptInvite } from './actions';
import { Logo } from '@/components/logo';
export default function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [state, action, pending] = useActionState(acceptInvite, {});
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form className="card w-full max-w-sm space-y-4" onSubmit={e => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}>
        <div className="text-center"><Logo size="lg" className="mb-5" /><h1 className="text-lg font-semibold">Welcome to TopBrainer Sales</h1>
          <p className="text-sm text-slate-500">Choose a password. Then sign in with your email and this password.</p></div>
        <input type="hidden" name="token" value={token} />
        <label className="block text-sm">Password<input name="password" type="password" autoComplete="new-password" required /></label>
        <label className="block text-sm">Password again<input name="confirm" type="password" autoComplete="new-password" required /></label>
        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        <button className="btn w-full" disabled={pending}>{pending ? 'Saving…' : 'Save password'}</button>
      </form>
    </main>
  );
}
