'use client';
import { startTransition, useActionState, useState } from 'react';
import { runAdminAction } from '@/app/(app)/admin-actions';

/** A form for admin actions: shows the error, the success message, and a copyable link if there is one. */
export function ActionForm({ id, submit, quiet, danger, className = 'space-y-3', confirm, action, children }:
  { id?: string; action?: string; submit: string; quiet?: boolean; danger?: boolean; className?: string; confirm?: string; children?: React.ReactNode }) {
  const [state, run, pending] = useActionState(runAdminAction, {});
  const [copied, setCopied] = useState(false);
  return (
    <form id={id} className={className} onSubmit={e => {
      e.preventDefault();
      if (confirm && !window.confirm(confirm)) return;
      const data = new FormData(e.currentTarget);
      data.set('_action', action ?? id ?? '');
      setCopied(false);
      startTransition(() => run(data));
    }}>
      {children}
      <button className={danger ? 'btn !bg-[#dc2626] !text-white' : quiet ? 'btn-quiet' : 'btn'} disabled={pending}>{pending ? 'Working…' : submit}</button>
      {state.error && <p className="w-full text-sm text-red-600">{state.error}</p>}
      {state.message && <p className="w-full text-sm text-green-700">{state.message}</p>}
      {state.link && (
        <div className="flex w-full items-center gap-2">
          <input readOnly value={state.link} aria-label="Invite link" onFocus={e => e.target.select()} />
          <button type="button" className="btn-quiet shrink-0" onClick={() => navigator.clipboard.writeText(state.link!).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy link'}</button>
        </div>
      )}
    </form>
  );
}
