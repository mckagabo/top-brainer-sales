'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Tells the server this person has the app open. Silent while the tab is in the background. */
export function Heartbeat() {
  useEffect(() => {
    const beat = () => { if (document.visibilityState === 'visible') fetch('/api/presence', { method: 'POST', redirect: 'manual' }).catch(() => {}); };
    beat();
    const t = setInterval(beat, 30_000);
    document.addEventListener('visibilitychange', beat);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', beat); };
  }, []);
  return null;
}

/** Re-reads the page's data every 20 seconds. Anything being typed stays as it is. */
export function LiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, 20_000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
