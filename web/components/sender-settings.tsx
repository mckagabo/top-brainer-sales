'use client';
import { useState, useTransition } from 'react';
import { removeSender, saveSender, testSender } from '@/app/mail-settings-actions';

type Saved = { address: string; fromName: string; host: string; port: number };
export function SenderSettings({ saved, own }: { saved: Saved | null; own: string | null }) {
  const [address, setAddress] = useState(saved?.address ?? '');
  const [fromName, setFromName] = useState(saved?.fromName ?? 'TopBrainer');
  const [host, setHost] = useState(saved?.host ?? 'smtp.hostinger.com');
  const [port, setPort] = useState(String(saved?.port ?? 465));
  const [password, setPassword] = useState('');
  const [to, setTo] = useState(own ?? '');
  const [result, setResult] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();
  const act = (work: () => Promise<{ error?: string; ok?: string }>) => start(async () => { setResult({}); setResult(await work()); });
  return (
    <div className="max-w-xl space-y-5 text-sm">
      <div><a className="text-indigo-700 hover:underline" href="/team">← Team</a>
        <h1 className="mt-2 text-xl font-semibold">Email settings</h1>
        <p className="mt-1 text-slate-500">The address that invites and password links are sent from. Emails to schools still go from each agent’s own mailbox.</p></div>
      <p className="card">{saved ? <>Invites are sent from <strong>{saved.address}</strong>.</>
        : own ? <>Nothing set here yet, so invites are sent from your own mailbox, <strong>{own}</strong>.</>
        : <>Invites are <strong>not being emailed yet</strong>. Fill in the form below, or connect your own mailbox in <a className="text-indigo-700 hover:underline" href="/email">My email</a>.</>}</p>
      <form className="card space-y-3" onSubmit={e => { e.preventDefault(); act(async () => {
        const r = await saveSender(address, fromName, host, Number(port), password);
        if (r.ok) setPassword('');
        return r;
      }); }}>
        <h2 className="text-base font-medium">{saved ? 'Change the sending address' : 'Use a company address'}</h2>
        <label className="block">Email address<input type="email" value={address} onChange={e => setAddress(e.target.value)} placeholder="noreply@topbrainer.com" autoComplete="off" /></label>
        <label className="block">Its password<input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder={saved ? 'Leave empty to keep the saved one' : ''} autoComplete="new-password" /></label>
        <label className="block">Name people will see<input value={fromName} onChange={e => setFromName(e.target.value)} /></label>
        <details><summary className="cursor-pointer text-slate-500">Mail server (already set for Hostinger)</summary>
          <div className="mt-3 space-y-3">
            <label className="block">Server<input value={host} onChange={e => setHost(e.target.value)} /></label>
            <label className="block">Port<input inputMode="numeric" value={port} onChange={e => setPort(e.target.value)} /></label>
          </div></details>
        <div className="flex gap-2"><button className="btn" disabled={pending}>{pending ? 'Checking…' : 'Save'}</button>
          {saved && <button type="button" className="btn-quiet" disabled={pending} onClick={() => { if (confirm(`Stop sending invites from ${saved.address}?`)) act(removeSender); }}>Remove</button>}</div>
      </form>
      {(saved || own) && <div className="card space-y-3">
        <h2 className="text-base font-medium">Try it</h2>
        <label className="block">Send a test email to<input type="email" value={to} onChange={e => setTo(e.target.value)} /></label>
        <button type="button" className="btn-quiet" disabled={pending} onClick={() => act(() => testSender(to))}>Send test</button>
      </div>}
      {result.error && <p className="text-red-600">{result.error}</p>}
      {result.ok && <p className="text-green-700">{result.ok}</p>}
    </div>
  );
}
