'use client';
import { useEffect, useState } from 'react';

type Mode = 'system' | 'light' | 'dark';
const icon = 'h-4 w-4 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]';
const OPTIONS: [Mode, string, React.ReactNode][] = [
  ['system', 'Same as my computer', <svg key="s" viewBox="0 0 24 24" className={icon}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>],
  ['light', 'Light', <svg key="l" viewBox="0 0 24 24" className={icon}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>],
  ['dark', 'Dark', <svg key="d" viewBox="0 0 24 24" className={icon}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>],
];
const stored = (): Mode => { try { const v = localStorage.getItem('theme'); return v === 'light' || v === 'dark' ? v : 'system'; } catch { return 'system'; } };
const apply = (m: Mode) => document.documentElement.classList.toggle('dark', m === 'dark' || (m === 'system' && matchMedia('(prefers-color-scheme: dark)').matches));

export function ThemeSwitch({ className = '' }: { className?: string }) {
  const [mode, setMode] = useState<Mode | null>(null);
  useEffect(() => {
    setMode(stored());
    const media = matchMedia('(prefers-color-scheme: dark)');
    const sync = () => { apply(stored()); setMode(stored()); };
    media.addEventListener('change', sync);
    window.addEventListener('storage', sync);
    return () => { media.removeEventListener('change', sync); window.removeEventListener('storage', sync); };
  }, []);
  const choose = (m: Mode) => {
    try { if (m === 'system') localStorage.removeItem('theme'); else localStorage.setItem('theme', m); } catch {}
    setMode(m); apply(m);
  };
  return (
    <div role="group" aria-label="Color theme" className={`inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-slate-100 p-0.5 ${className}`}>
      {OPTIONS.map(([m, label, svg]) => <button key={m} type="button" title={label} aria-label={label} aria-pressed={mode === m} onClick={() => choose(m)}
        className={`rounded-full p-1.5 transition-colors ${mode === m ? 'bg-surface text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-900'}`}>{svg}</button>)}
    </div>
  );
}

