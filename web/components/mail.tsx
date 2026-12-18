'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { checkNow, connectMail, disconnectMail, sendEmail, testMail, updateLogo, updateSignature } from '@/app/mail-actions';
import { signatureHtml } from '@/lib/signature';

type Result = { error?: string; ok?: string };
function useRun() {
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  const run = (work: () => Promise<Result>, after?: () => void) => start(async () => {
    setResult({});
    const r = await work();
    setResult(r);
    if (r.ok) after?.();
  });
  return { result, pending, run };
}
const Note = ({ r }: { r: Result }) => r.error ? <p className="text-red-600">{r.error}</p> : r.ok ? <p className="text-green-700">{r.ok}</p> : null;

export function MailSettings({ address, problem, signature, logo }: { address: string | null; problem: string | null; signature: string; logo: string | null }) {
  const [email, setEmail] = useState(address ?? '');
  const [password, setPassword] = useState('');
  const [sig, setSig] = useState(signature);
  const { result, pending, run } = useRun();
  return (
    <div className="max-w-xl space-y-4 text-sm">
      <h1 className="text-xl font-semibold">My email</h1>
      {address && <div className="card space-y-3">
        <p>Connected as <span className="font-medium">{address}</span></p>
        {problem && <p className="text-red-600">{problem}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-quiet" disabled={pending} onClick={() => run(testMail)}>Send a test to myself</button>
          <button type="button" className="btn-quiet" disabled={pending} onClick={() => run(checkNow)}>Check for replies now</button>
          <button type="button" className="btn-quiet" disabled={pending} onClick={() => { if (confirm('Disconnect this mailbox? The app will stop sending and tracking replies for you.')) run(disconnectMail); }}>Disconnect</button>
        </div>
      </div>}
      <form className="card space-y-3" onSubmit={e => { e.preventDefault(); run(() => connectMail(email, password, sig), () => setPassword('')); }}>
        <h2 className="font-medium">{address ? 'Change mailbox or password' : 'Connect your @topbrainer.com mailbox'}</h2>
        <label className="block">Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@topbrainer.com" autoComplete="off" /></label>
        <label className="block">Mailbox password<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" />
          <span className="text-xs text-slate-500">The one you use on Hostinger webmail. It is stored encrypted.</span></label>
        <label className="block">Signature, added under every email<textarea rows={6} value={sig} onChange={e => setSig(e.target.value)} /></label>
        <p className="text-xs text-slate-500">Put <code>**stars**</code> around words to make them bold. Write <code>[logo]</code> on its own line where your logo should go.</p>
        {address && <div className="space-y-2"><p>Logo</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn-quiet cursor-pointer">{logo ? 'Change logo' : 'Upload logo'}
              <input type="file" accept="image/png,image/jpeg" className="hidden" disabled={pending} onChange={e => {
                const f = e.target.files?.[0]; e.target.value = '';
                if (!f) return;
                run(async () => {
                  if (f.size > 500_000) return { error: 'That picture is too big. Use one under 500 KB.' };
                  const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = no; r.readAsDataURL(f); });
                  return updateLogo(data);
                });
              }} /></label>
            {logo && <button type="button" className="btn-quiet" disabled={pending} onClick={() => run(() => updateLogo(null))}>Remove logo</button>}
          </div></div>}
        <div className="space-y-1"><p>How it will look</p>
          <div className="rounded-lg border border-slate-200 bg-[#ffffff] p-3 text-[#111111] [&_a]:text-blue-700 [&_a]:underline" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
            dangerouslySetInnerHTML={{ __html: signatureHtml(sig, logo) }} /></div>
        <div className="flex gap-2"><button className="btn" disabled={pending || !email || !password}>{pending ? 'Working…' : address ? 'Save' : 'Connect'}</button>
          {address && <button type="button" className="btn-quiet" disabled={pending} onClick={() => run(() => updateSignature(sig))}>Save signature only</button>}</div>
      </form>
      <Note r={result} />
      <p className="text-slate-500">The app checks your inbox every 2 minutes. It only keeps emails that come from your prospects or answer something you sent from here.</p>
    </div>
  );
}

type Contact = { id: number; name: string | null; role: string | null; email: string | null };

const addresses = (text: string) => text.toLowerCase().split(/[,;\s]+/).filter(Boolean);
/** A Cc or Bcc field with one-click buttons for the school's other contacts and for teammates. */
function Recipients({ label, placeholder, value, onChange, contacts, team, taken, everyone }: {
  label: string; placeholder: string; value: string; onChange: (v: string) => void;
  contacts: Contact[]; team: { name: string; address: string }[]; taken: string[]; everyone?: string;
}) {
  const used = new Set([...addresses(value), ...taken]);
  const add = (list: string[]) => onChange([value.trim().replace(/[,;]+$/, ''), ...list].filter(Boolean).join(', '));
  const left = [...new Map(contacts.map(c => [c.email!.trim().toLowerCase(), c])).entries()].filter(([e]) => !used.has(e));
  const chip = 'btn-quiet !py-1 text-xs';
  return (
    <div className="space-y-1.5"><label className="block">{label}<input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} /></label>
      <div className="flex flex-wrap gap-1">
        {left.map(([e, c]) => <button key={e} type="button" className={chip} title={e} onClick={() => add([e])}>+ {c.name ? [c.name, c.role].filter(Boolean).join(' · ') : e}</button>)}
        {everyone && left.length > 1 && <button type="button" className={chip} onClick={() => add(left.map(([e]) => e))}>+ Everyone at {everyone}</button>}
        {team.filter(t => !used.has(t.address.toLowerCase())).map(t => <button key={t.address} type="button" className={chip} title={t.address} onClick={() => add([t.address])}>+ {t.name} (team)</button>)}
      </div>
    </div>
  );
}
export function SendEmail({ institution, contacts, draft, connected, team, school }: { school: string; team: { name: string; address: string }[]; institution: number; contacts: Contact[]; draft: { id: number; subject: string | null; body: string } | null; connected: string | null }) {
  const usable = contacts.filter(c => c.email);
  const [to, setTo] = useState(usable[0]?.id ?? 0);
  const [subject, setSubject] = useState(draft?.subject ?? '');
  const [body, setBody] = useState(draft?.body ?? '');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  // a newly written draft fills the form; text the agent already changed is only replaced if they agree
  const loaded = useRef(draft);
  useEffect(() => {
    const prev = loaded.current;
    if (!draft || draft.id === prev?.id) return;
    loaded.current = draft;
    const untouched = (!subject.trim() && !body.trim()) || (subject === (prev?.subject ?? '') && body === (prev?.body ?? ''));
    if (untouched || confirm('The assistant wrote a new email. Replace what’s in the form with it?')) { setSubject(draft.subject ?? ''); setBody(draft.body); }
  }, [draft?.id]);
  const { result, pending, run } = useRun();
  const first = usable[0]?.id ?? 0; // the main contact, when there is one
  useEffect(() => { setTo(first); }, [first]);
  const target = usable.find(c => c.id === to) ?? usable[0];
  return (
    <section id="send-email" className="card space-y-3 text-sm">
      <h2 className="text-base font-medium">Send an email</h2>
      {!connected ? <p className="text-slate-500"><Link className="text-indigo-700 hover:underline" href="/email">Connect your email</Link> to send from here.</p>
        : !usable.length ? <p className="text-slate-500">Add a contact with an email address first.</p> : <>
        <p className="text-slate-500">From {connected}</p>
        <label className="block">To<select value={target.id} onChange={e => setTo(Number(e.target.value))}>
          {usable.map(c => <option key={c.id} value={c.id}>{c.name ? `${c.name} <${c.email}>` : c.email}</option>)}</select></label>
        <Recipients label="Cc (optional)" placeholder="Click a name below, or type an email address" value={cc} onChange={setCc}
          contacts={usable} team={team} everyone={school} taken={[target.email!.trim().toLowerCase(), ...addresses(bcc)]} />
        <Recipients label="Bcc (optional, hidden from the school)" placeholder="name@topbrainer.com" value={bcc} onChange={setBcc}
          contacts={[]} team={team} taken={[target.email!.trim().toLowerCase(), ...addresses(cc)]} />
        <label className="block">Subject<input dir="auto" value={subject} onChange={e => setSubject(e.target.value)} /></label>
        <label className="block">Message<textarea dir="auto" rows={10} value={body} onChange={e => setBody(e.target.value)} placeholder="Write it here. Your signature is added automatically." /></label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={pending || !subject.trim() || !body.trim()} onClick={() => { if (confirm(`Send this email to ${target.email}${cc.trim() ? `\nwith Cc: ${cc.trim()}` : ''}${bcc.trim() ? `\nwith Bcc: ${bcc.trim()}` : ''}?`)) run(() => sendEmail(institution, target.id, subject, body, cc, bcc, draft?.id ?? null), () => { setSubject(''); setBody(''); setCc(''); setBcc(''); }); }}>{pending ? 'Sending…' : 'Send'}</button>
        </div>
        <Note r={result} />
      </>}
    </section>
  );
}
