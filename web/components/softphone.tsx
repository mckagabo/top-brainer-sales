'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Call, Device } from '@twilio/voice-sdk';

type Last = { institution: number; seconds: number; direction: 'Inbound' | 'Outbound' } | null;
type Ctx = { ready: boolean; busy: boolean; message: string; last: Last; call: (institution: number, contact: number, label: string) => void };
const PhoneCtx = createContext<Ctx>({ ready: false, busy: false, message: '', last: null, call: () => {} });
export const usePhone = () => useContext(PhoneCtx);

type Active = { call: Call; label: string; institution: number | null; direction: 'Inbound' | 'Outbound'; phase: 'ringing-in' | 'calling' | 'live'; since: number };

export function Softphone({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const device = useRef<Device | null>(null);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('Connecting the phone…');
  const [active, setActive] = useState<Active | null>(null);
  const [starting, setStarting] = useState(false);
  const [last, setLast] = useState<Last>(null);
  const [muted, setMuted] = useState(false);
  const [keys, setKeys] = useState(false);
  const [, tick] = useState(0);

  const track = (call: Call, info: Omit<Active, 'call' | 'since'>) => {
    let since = 0;
    setActive({ ...info, call, since }); setMuted(false); setKeys(false);
    const end = () => {
      setActive(null);
      if (info.institution) setLast({ institution: info.institution, seconds: since ? Math.round((Date.now() - since) / 1000) : 0, direction: info.direction });
    };
    call.on('accept', () => { since = Date.now(); setActive({ ...info, call, phase: 'live', since }); });
    call.on('disconnect', end); call.on('cancel', end); call.on('reject', end);
    call.on('error', (e: Error) => { setMessage(`Call failed: ${e.message}`); end(); });
  };

  useEffect(() => {
    let gone = false;
    const getToken = () => fetch('/api/twilio/token').then(r => r.json());
    (async () => {
      const res = await getToken();
      if (gone) return;
      if (!res.configured) { setMessage('Calling is off until the Twilio keys are added (see README).'); return; }
      const { Device } = await import('@twilio/voice-sdk');
      if (gone) return;
      const d = new Device(res.token, { closeProtection: true });
      device.current = d;
      d.on('registered', () => { setReady(true); setMessage(''); });
      d.on('unregistered', () => setReady(false));
      d.on('error', (e: Error) => setMessage(`Phone error: ${e.message}`));
      d.on('tokenWillExpire', async () => { const t = await getToken(); if (t.token) d.updateToken(t.token); });
      d.on('incoming', (call: Call) => {
        const id = Number(call.customParameters.get('institutionId')) || null;
        track(call, { label: call.customParameters.get('label') || call.parameters.From || 'Unknown caller', institution: id, direction: 'Inbound', phase: 'ringing-in' });
      });
      await d.register();
    })().catch(e => setMessage(`Phone error: ${e.message}`));
    return () => { gone = true; device.current?.destroy(); device.current = null; };
  }, []);

  const live = active?.phase === 'live';
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => tick(n => n + 1), 1000);
    return () => clearInterval(t);
  }, [live]);

  const call = async (institution: number, contact: number, label: string) => {
    if (!device.current || active || starting) return;
    setStarting(true); setMessage('');
    try {
      const c = await device.current.connect({ params: { institutionId: String(institution), contactId: String(contact) } });
      track(c, { label, institution, direction: 'Outbound', phase: 'calling' });
    } catch (e) { setMessage(`Could not start the call: ${(e as Error).message}`); }
    finally { setStarting(false); }
  };

  const secs = active?.since ? Math.floor((Date.now() - active.since) / 1000) : 0;
  return (
    <PhoneCtx.Provider value={{ ready, busy: !!active || starting, message, last, call }}>
      {children}
      {active ? (
        <div className="fixed inset-x-0 bottom-4 mx-auto w-[min(32rem,calc(100%-2rem))] rounded-xl border border-neutral-700 bg-neutral-900 p-4 text-white shadow-lg">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 basis-full sm:flex-1 sm:basis-0"><p className="truncate font-medium">{active.label}</p>
              <p className="text-xs text-neutral-300">{active.phase === 'ringing-in' ? 'Incoming call' : live ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : 'Calling…'}</p></div>
            {active.phase === 'ringing-in' ? <>
              <button className="btn max-sm:flex-1 max-sm:py-3 !bg-green-600 !text-white" onClick={() => { active.call.accept(); if (active.institution) router.push(`/prospects/${active.institution}`); }}>Answer</button>
              <button className="btn max-sm:flex-1 max-sm:py-3 !bg-[#dc2626] !text-white" onClick={() => { active.call.reject(); setActive(null); }}>Decline</button>
            </> : <>
              {live && <><button className="btn max-sm:flex-1 max-sm:py-3 !bg-neutral-700 !text-white" onClick={() => { active.call.mute(!muted); setMuted(!muted); }}>{muted ? 'Unmute' : 'Mute'}</button>
                <button className="btn max-sm:flex-1 max-sm:py-3 !bg-neutral-700 !text-white" onClick={() => setKeys(!keys)}>Keypad</button></>}
              <button className="btn max-sm:flex-1 max-sm:py-3 !bg-[#dc2626] !text-white" onClick={() => active.call.disconnect()}>Hang up</button>
            </>}
          </div>
          {live && keys && <div className="mt-3 grid grid-cols-3 gap-2">{'123456789*0#'.split('').map(k =>
            <button key={k} className="rounded-md bg-neutral-700 py-3 hover:bg-neutral-600 sm:py-2" onClick={() => active.call.sendDigits(k)}>{k}</button>)}</div>}
        </div>
      ) : message && (
        <div className="fixed inset-x-0 bottom-4 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-full bg-amber-100 px-4 py-2 text-xs text-amber-900">{message}</div>
      )}
    </PhoneCtx.Provider>
  );
}
