'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/** On a phone the links hide behind a Menu button; on a bigger screen they sit in the bar as before. */
export function NavMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  return (
    <>
      <button type="button" className="btn-quiet ml-auto md:hidden" aria-expanded={open} aria-controls="nav-panel" onClick={() => setOpen(o => !o)}>{open ? 'Close' : 'Menu'}</button>
      <div id="nav-panel" className={`basis-full ${open ? 'flex flex-col' : 'hidden'} md:contents`}>{children}</div>
    </>
  );
}
