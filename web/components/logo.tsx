import { useId } from 'react';

const LEFT = 'M0,0 C0,-62-26,-86-58,-80 C-86,-76-100,-52-98,-26 C-96,0-86,16-72,26 C-58,36-44,34-34,42 C-24,48-22,62-12,68 C-5,72 0,68 0,60Z';
const RIGHT = 'M0,0 C0,-62 26,-86 58,-80 C86,-76 100,-52 98,-26 C96,0 86,16 72,26 C58,36 44,34 34,42 C24,48 22,62 12,68 C5,72 0,68 0,60Z';

const SIZES = {
  sm: { mark: 'h-9', gap: 'gap-2.5', top: 'text-[7px] tracking-[4px] mb-0.5', name: 'text-[19px]', tag: 'text-[8px] tracking-[0.8px] mt-1' },
  lg: { mark: 'h-14', gap: 'gap-3.5', top: 'text-[10px] tracking-[6px] mb-1', name: 'text-[30px]', tag: 'text-xs tracking-[1px] mt-1.5' },
};

/** The TopBrainer logo, same drawing as the company emails. It takes the text color, so it is black in light mode and white in dark. */
export function Logo({ size = 'sm', className = '' }: { size?: keyof typeof SIZES; className?: string }) {
  const id = useId();
  const s = SIZES[size];
  return (
    <span role="img" aria-label="TopBrainer. Wisdom That Works." className={`inline-flex items-center text-slate-900 ${s.gap} ${className}`}>
      <svg viewBox="-105 -95 210 175" className={`${s.mark} w-auto shrink-0`} aria-hidden>
        <mask id={id} maskUnits="userSpaceOnUse" x="-105" y="-95" width="210" height="175">
          <rect x="-105" y="-95" width="210" height="175" fill="#fff" /><rect x="-2" y="-82" width="4" height="152" fill="#000" />
        </mask>
        <g mask={`url(#${id})`} fill="currentColor"><path d={LEFT} /><path d={RIGHT} /></g>
        <path fill="#22c55e" d="M-22,60 Q0,80 22,60 L16,60 Q0,74-16,60Z" />
      </svg>
      <span className="flex flex-col text-left leading-none" aria-hidden>
        <span className={`font-bold text-slate-500 ${s.top}`}>TOP</span>
        <span className={`font-extrabold tracking-tight ${s.name}`}>BRAINER</span>
        <span className={`whitespace-nowrap text-slate-600 ${s.tag}`}>Wisdom That <strong>Works</strong><span className="text-[#22c55e]">.</span></span>
      </span>
    </span>
  );
}
