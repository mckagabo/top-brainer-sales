'use client';
import { useEffect, useState } from 'react';

/** Shown while the app searches or the assistant writes: moving dots, what is happening, and placeholder lines. */
export function Thinking({ steps, lines = 4, scan = false }: { steps: string[]; lines?: number; scan?: boolean }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const step = steps[Math.min(Math.floor(seconds / 6), steps.length - 1)];
  const widths = ['w-11/12', 'w-full', 'w-4/5', 'w-2/3', 'w-5/6', 'w-3/5'];
  return (
    <div role="status" className="space-y-4 rounded-2xl border border-brand/30 bg-brand/5 p-4">
      <div className="flex items-center gap-3">
        {scan ? <span className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border border-brand/40 bg-brand/10" aria-hidden>
          <span className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,transparent_55%,color-mix(in_srgb,var(--color-brand)_55%,transparent))] motion-safe:animate-[spin_1.8s_linear_infinite]" />
          <span className="absolute inset-2 rounded-full border border-brand/40 motion-safe:animate-ping" />
          <svg viewBox="0 0 24 24" className="relative h-5 w-5 fill-none stroke-slate-900 stroke-2 [stroke-linecap:round]"><circle cx="10.5" cy="10.5" r="6" /><path d="m15.5 15.5 5 5" /></svg>
        </span> : <span className="flex gap-1" aria-hidden>{[0, 1, 2].map(i =>
          <span key={i} className="h-2 w-2 rounded-full bg-brand motion-safe:animate-bounce" style={{ animationDelay: `${i * 140}ms` }} />)}</span>}
        <span key={step} className="flex-1 text-sm font-medium text-slate-900">{step}…</span>
        <span className="text-xs tabular-nums text-slate-500" aria-hidden>{seconds}s</span>
      </div>
      <div className="space-y-2" aria-hidden>{Array.from({ length: lines }, (_, i) =>
        <div key={i} className={`h-2.5 ${widths[i % widths.length]} rounded-full bg-[linear-gradient(90deg,var(--color-slate-200)_25%,color-mix(in_srgb,var(--color-brand)_35%,transparent)_50%,var(--color-slate-200)_75%)] bg-[length:200%_100%] motion-safe:animate-shimmer`} style={{ animationDelay: `${i * 120}ms` }} />)}</div>
    </div>
  );
}
