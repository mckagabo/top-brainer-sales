import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export type Page = { url: string; text: string };

const privateIp = (ip: string) =>
  isIP(ip) === 6 ? /^(::|f[cd]|fe[89ab])/i.test(ip)
    : /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(ip + '.');

/** Only ordinary public websites: the address comes from the CRM, so it must not reach our own network. */
async function isPublic(u: URL) {
  if (!/^https?:$/.test(u.protocol) || u.port || u.username || u.password) return false;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return false;
  try {
    const all = await lookup(host, { all: true });
    return all.length > 0 && all.every(a => !privateIp(a.address));
  } catch { return false; }
}

async function get(start: string): Promise<{ url: string; html: string } | null> {
  let url = start;
  try {
    for (let hop = 0; hop < 5; hop++) {
      if (!(await isPublic(new URL(url)))) return null;
      const r = await fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(8_000),
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; ProspectResearch/1.0)', accept: 'text/html' } });
      const to = r.headers.get('location');
      if (r.status >= 300 && r.status < 400 && to) { url = new URL(to, url).href; continue; }
      if (!r.ok || !r.body || !/html/i.test(r.headers.get('content-type') ?? '')) return null;
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const c of r.body as any) { chunks.push(c); if ((size += c.length) > 1_500_000) break; }
      return { url, html: Buffer.concat(chunks).toString('utf8') };
    }
  } catch {}
  return null;
}

function toText(html: string) {
  const direct = [...html.matchAll(/href=["'](?:mailto|tel):([^"'?]+)/gi)].map(m => m[1]);
  const text = html.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#64;/g, '@').replace(/\s+/g, ' ').trim();
  // contact details usually sit in the footer, so keep the end of long pages too
  const short = text.length > 6000 ? text.slice(0, 4500) + ' … ' + text.slice(-1500) : text;
  return [...new Set(direct)].slice(0, 10).join(' ') + ' ' + short;
}

export async function readWebsite(site: string): Promise<Page[]> {
  const home = await get(site);
  if (!home) return [];
  const bare = (h: string) => h.replace(/^www\./, '');
  const host = bare(new URL(home.url).hostname);
  const links = new Set<string>();
  for (const m of home.html.matchAll(/href=["']([^"'#]+)/gi)) {
    try {
      const u = new URL(m[1], home.url);
      if (bare(u.hostname) === host && /contact|about|a-propos|nous-joindre/i.test(u.pathname) && u.href !== home.url) links.add(u.href);
    } catch {}
  }
  const rest = await Promise.all([...links].sort((a, b) => Number(/contact|joindre/i.test(b)) - Number(/contact|joindre/i.test(a))).slice(0, 3).map(get));
  return [home, ...rest.filter(p => p !== null)].map(p => ({ url: p.url, text: toText(p.html) }));
}
