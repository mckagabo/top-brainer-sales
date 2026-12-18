// Spots a country named inside the typed words, so the page can warn when the country box says something else.
const ALIASES: Record<string, string> = {
  usa: 'United States', us: 'United States', 'u.s.': 'United States', 'u.s.a.': 'United States', america: 'United States', 'united states of america': 'United States',
  uk: 'United Kingdom', 'u.k.': 'United Kingdom', england: 'United Kingdom', scotland: 'United Kingdom', wales: 'United Kingdom', britain: 'United Kingdom', 'great britain': 'United Kingdom',
  uae: 'United Arab Emirates', emirates: 'United Arab Emirates', dubai: 'United Arab Emirates', 'abu dhabi': 'United Arab Emirates',
  korea: 'South Korea', holland: 'Netherlands', russia: 'Russia',
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Countries named in the text, in order of appearance. `names` is the list of real country names. */
export function mentionedCountries(text: string, names: string[]): string[] {
  const t = ` ${text.toLowerCase()} `;
  const hits: { at: number; name: string }[] = [];
  const check = (word: string, name: string) => {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc(word.toLowerCase())}(?![\\p{L}\\p{N}])`, 'gu');
    for (const m of t.matchAll(re)) {
      if (/\bnew $/.test(t.slice(0, m.index))) continue; // "New Mexico", "New Zealand" is a real country, handled below
      hits.push({ at: m.index!, name });
    }
  };
  for (const [a, n] of Object.entries(ALIASES)) check(a, n);
  for (const n of names) if (n.length > 3) check(n, n);
  if (/\bnew zealand\b/.test(t)) hits.push({ at: t.indexOf('new zealand'), name: 'New Zealand' });
  const seen = new Set<string>();
  return hits.sort((a, b) => a.at - b.at).map(h => h.name).filter(n => names.includes(n) && !seen.has(n) && seen.add(n));
}
