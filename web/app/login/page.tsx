'use client';
import { useActionState } from 'react';
import { login } from '../actions';
import { ThemeSwitch } from '@/components/theme';
import { Logo } from '@/components/logo';
export default function Login() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <main className="relative flex min-h-screen items-center justify-center p-4">
      <ThemeSwitch className="!absolute right-4 top-4" />
      <form action={action} className="card w-full max-w-sm space-y-4">
        <div className="text-center"><Logo size="lg" className="mb-5" /><h1 className="text-lg font-semibold">Sales</h1>
          <p className="text-sm text-slate-500">Sign in to see your prospects and make calls.</p></div>
        <label className="block text-sm">Email<input name="email" type="email" required autoFocus /></label>
        <label className="block text-sm">Password<input name="password" type="password" required /></label>
        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        <button className="btn w-full" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
