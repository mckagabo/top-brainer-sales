'use client';
import { useEffect, useRef, useState } from 'react';

const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>('input[name="ids"][form="assign"]'));

/** Header checkbox: ticks or unticks every prospect in the list below (all the ones the filter found). */
export function SelectAll() {
  const ref = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<'none' | 'some' | 'all'>('none');
  useEffect(() => {
    const sync = () => { const b = boxes(), n = b.filter(x => x.checked).length; setState(n === 0 ? 'none' : n === b.length ? 'all' : 'some'); };
    document.addEventListener('change', sync); sync();
    const watch = new MutationObserver(sync); watch.observe(document.body, { childList: true, subtree: true });
    return () => { document.removeEventListener('change', sync); watch.disconnect(); };
  }, []);
  useEffect(() => { if (ref.current) ref.current.indeterminate = state === 'some'; }, [state]);
  return <input ref={ref} type="checkbox" aria-label="Select all prospects in this list" checked={state === 'all'} className="!w-auto"
    onChange={e => { boxes().forEach(b => { b.checked = e.target.checked; }); document.dispatchEvent(new Event('change')); }} />;
}

/** "12 ticked" next to the Assign button. */
export function TickedCount() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const sync = () => setN(boxes().filter(x => x.checked).length);
    document.addEventListener('change', sync); sync();
    const watch = new MutationObserver(sync); watch.observe(document.body, { childList: true, subtree: true });
    return () => { document.removeEventListener('change', sync); watch.disconnect(); };
  }, []);
  return <span className="font-medium">{n} ticked</span>;
}
