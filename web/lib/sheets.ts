import 'server-only';
import { Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import { service } from '@/lib/directus';
import { people } from '@/lib/admin';
import { toE164 } from '@/lib/phone';
import { countryCode } from '@/lib/countries';
import { exclusive, sameSchool } from '@/lib/prospecting';

export class SheetError extends Error {}

const COLUMNS = [
  ['school_id', 'School ID', 10], ['contact_id', 'Contact ID', 11], ['school', 'School', 42], ['country', 'Country', 16],
  ['region', 'Region', 18], ['city', 'City', 18], ['website', 'Website', 34], ['contact', 'Contact name', 24],
  ['role', 'Contact role', 24], ['email', 'Email', 32], ['phone', 'Phone', 19],
  ['status', 'Status', 16], ['agent', 'Agent', 16], ['dnc', 'Do not call', 12],
] as const;
type Key = (typeof COLUMNS)[number][0];

type Inst = { id: number; code: string | null; name: string | null; country: string | null; region: string | null; city: string | null; website: string | null; stage: string | null; owner: string | null; opted_out: boolean | null };
type Contact = { id: number; institution: number | null; name: string | null; role: string | null; email: string | null; phone: string | null };
const load = () => Promise.all([
  service<Inst[]>('GET', '/items/institutions?fields=id,code,name,country,region,city,website,stage,owner,opted_out&sort=name&limit=-1'),
  service<Contact[]>('GET', '/items/contacts?fields=id,institution,name,role,email,phone&sort=id&limit=-1'),
]);

export async function workbook(empty: boolean) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Prospects', { views: [{ state: 'frozen', ySplit: 1 }] });
  const cols = empty ? COLUMNS.filter(c => !['school_id', 'contact_id', 'status', 'agent'].includes(c[0])) : COLUMNS;
  ws.columns = cols.map(([key, header, width]) => ({ key, header, width, style: key === 'phone' ? { numFmt: '@' } : {} }));
  ws.getRow(1).font = { bold: true };
  if (!empty) {
    const [schools, contacts] = await load();
    const names = new Map((await people()).map(p => [p.id, p.name]));
    for (const s of schools) {
      const own = contacts.filter(c => c.institution === s.id);
      for (const c of own.length ? own : [null]) ws.addRow({
        school_id: s.id, contact_id: c?.id ?? '', school: s.name ?? '', country: s.country ?? '', region: s.region ?? '', city: s.city ?? '', website: s.website ?? '',
        contact: c?.name ?? '', role: c?.role ?? '', email: c?.email ?? '', phone: c?.phone ?? '',
        status: s.stage ?? '', agent: (s.owner && names.get(s.owner)) || '', dnc: s.opted_out ? 'Yes' : '',
      });
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const squash = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
const HEADERS: Record<string, Key> = {
  ...Object.fromEntries(COLUMNS.map(([key, header]) => [squash(header), key])),
  id: 'school_id', name: 'school', schoolname: 'school', institution: 'school', organization: 'school', province: 'region', state: 'region',
  contactperson: 'contact', role: 'role', title: 'role', emailaddress: 'email', phonenumber: 'phone', telephone: 'phone', stage: 'status', owner: 'agent',
};

type Row = { line: number } & Partial<Record<Key, string>>;

export async function readRows(file: File): Promise<Row[]> {
  if (file.size > 8 * 1024 * 1024) throw new SheetError('That file is over 8 MB. Split it into smaller files.');
  const wb = new ExcelJS.Workbook();
  const buf = Buffer.from(await file.arrayBuffer());
  let ws: ExcelJS.Worksheet | undefined;
  try {
    if (/\.csv$/i.test(file.name)) ws = await wb.csv.read(Readable.from([buf.toString('utf8').replace(/^﻿/, '')]), { map: (v: string) => v });
    else if (/\.xlsx$/i.test(file.name)) { await wb.xlsx.load(buf as any); ws = wb.worksheets[0]; }
    else throw new SheetError('Choose an Excel file (.xlsx) or a .csv file. An old .xls file needs to be saved as .xlsx first.');
  } catch (e) {
    if (e instanceof SheetError) throw e;
    throw new SheetError('This file could not be opened. Save it again as .xlsx and retry.');
  }
  if (!ws || ws.rowCount < 2) throw new SheetError('The file has no rows under the column names.');
  if (ws.rowCount > 10001) throw new SheetError('The file has more than 10,000 rows. Split it into smaller files.');
  const keys = new Map<number, Key>();
  ws.getRow(1).eachCell((cell, n) => {
    const k = HEADERS[squash(cell.text)];
    if (k && ![...keys.values()].includes(k)) keys.set(n, k);
  });
  if (![...keys.values()].includes('school')) throw new SheetError('I can’t find a column called “School”. The first row must have the column names. Download the empty template to see them.');
  const rows: Row[] = [];
  ws.eachRow((r, line) => {
    if (line === 1) return;
    const row: Row = { line };
    for (const [n, k] of keys) {
      let t = '';
      try { t = String(r.getCell(n).text ?? '').trim().slice(0, 1000); } catch {}
      if (t) row[k] = t;
    }
    if (Object.keys(row).length > 1) rows.push(row);
  });
  if (!rows.length) throw new SheetError('The file has no rows under the column names.');
  return rows;
}

const phoneOf = (raw: string, country?: string | null) => {
  const c = countryCode(country) || 'CA';
  return toE164(raw, c) ?? (/^\d{10,15}$/.test(raw) ? toE164(`+${raw}`) : null);
};

type SchoolField = 'name' | 'country' | 'region' | 'city' | 'website';
type ContactField = 'name' | 'role' | 'email' | 'phone';
const LABEL: Record<string, string> = { name: 'Name', country: 'Country', region: 'Region', city: 'City', website: 'Website', role: 'Role', email: 'Email', phone: 'Phone' };
type ContactData = Record<ContactField, string | null>;

export type Conflict = { key: string; school: string; what: string; current: string; file: string };
export type Plan = {
  add: { data: Record<SchoolField, string | null> & { opted_out: boolean }; contacts: ContactData[] }[];
  fills: { school: string; what: string; value: string; target: 'institutions' | 'contacts'; id: number; field: string }[];
  newContacts: { school: string; institution: number; data: ContactData }[];
  conflicts: (Conflict & { target: 'institutions' | 'contacts'; id: number; field: string })[];
  problems: string[];
  unchanged: number;
};

export function plan(rows: Row[], schools: Inst[], contacts: Contact[]): Plan {
  const out: Plan = { add: [], fills: [], newContacts: [], conflicts: [], problems: [], unchanged: 0 };
  const touched = new Set<number>(), matched = new Set<number>();
  const pending = new Map<number, ContactData[]>();

  const compare = (target: 'institutions' | 'contacts', school: Inst, id: number, field: string, current: string | null, value: string | null, label: string) => {
    if (!value) return;
    const cur = (current ?? '').trim();
    if (!cur) {
      if (out.fills.some(f => f.target === target && f.id === id && f.field === field)) return;
      out.fills.push({ school: school.name ?? '', what: label, value, target, id, field });
    } else {
      const same = field === 'phone' ? (phoneOf(cur, school.country) ?? cur) === value
        : field === 'website' ? cur.replace(/^https?:\/\/(www\.)?|\/+$/gi, '').toLowerCase() === value.replace(/^https?:\/\/(www\.)?|\/+$/gi, '').toLowerCase()
        : field === 'email' ? cur.toLowerCase() === value.toLowerCase() : cur === value;
      if (same) return;
      const key = JSON.stringify([target, id, field, value]);
      if (out.conflicts.some(c => c.key === key)) return;
      out.conflicts.push({ key, school: school.name ?? '', what: label, current: cur, file: value, target, id, field });
    }
    touched.add(school.id);
  };

  for (const r of rows) {
    const bad = (m: string) => out.problems.push(`Row ${r.line}${r.school ? ` (${r.school})` : ''}: ${m}`);
    if (!r.school || !squash(r.school)) { bad('no school name, so this row is left out.'); continue; }
    let website: string | null = null;
    if (r.website) {
      const w = /^https?:\/\//i.test(r.website) ? r.website : `https://${r.website}`;
      try { if (!new URL(w).hostname.includes('.')) throw 0; website = w; } catch { bad(`“${r.website}” is not a website, so the website is left out.`); }
    }
    let email: string | null = null;
    if (r.email) {
      if (/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(r.email)) email = r.email;
      else bad(`“${r.email}” is not a valid email, so the email is left out.`);
    }
    const byId = schools.find(s => String(s.id) === r.school_id);
    const inFile = { name: r.school, website };
    const s = (byId && (sameSchool(inFile, byId) || (r.contact_id && contacts.some(c => String(c.id) === r.contact_id && c.institution === byId.id))) ? byId : undefined)
      ?? schools.find(x => squash(x.name ?? '') === squash(r.school!)) ?? schools.find(x => sameSchool(inFile, x));
    const country = r.country || s?.country || null;
    let phone: string | null = null;
    if (r.phone) {
      phone = phoneOf(r.phone, country);
      // A number already saved in an older format is not a problem.
      if (!phone && !contacts.some(c => c.institution === s?.id && c.phone === r.phone)) bad(`“${r.phone}” is not a valid phone number, so the phone is left out. Outside Canada/USA, start it with + and the country code.`);
    }
    const c: ContactData = { name: r.contact ?? null, role: r.role ?? null, email, phone };
    const hasContact = Object.values(c).some(Boolean);

    if (!s) {
      let n = out.add.find(a => sameSchool(inFile, a.data));
      if (!n) out.add.push(n = { data: { name: r.school, country: null, region: null, city: null, website: null, opted_out: false }, contacts: [] });
      n.data.country ||= r.country ?? null; n.data.region ||= r.region ?? null; n.data.city ||= r.city ?? null; n.data.website ||= website;
      if (/^(yes|y|true|1|oui)$/i.test(r.dnc ?? '')) n.data.opted_out = true;
      if (hasContact && !n.contacts.some(x => JSON.stringify(x) === JSON.stringify(c))) n.contacts.push(c);
      continue;
    }

    matched.add(s.id);
    const file: Record<SchoolField, string | null> = { name: r.school, country: r.country ?? null, region: r.region ?? null, city: r.city ?? null, website };
    for (const f of Object.keys(file) as SchoolField[]) compare('institutions', s, s.id, f, s[f], file[f], LABEL[f]);
    if (!hasContact) continue;
    const own = contacts.filter(x => x.institution === s.id);
    const match = own.find(x => String(x.id) === r.contact_id)
      ?? (email ? own.find(x => x.email?.toLowerCase() === email!.toLowerCase()) : undefined)
      ?? (phone ? own.find(x => x.phone && phoneOf(x.phone, s.country) === phone) : undefined)
      ?? (c.name ? own.find(x => x.name && squash(x.name) === squash(c.name!)) : undefined)
      ?? (own.length === 1 && !c.name && !c.role ? own[0] : undefined)
      ?? (own.length === 1 && (!c.name || !own[0].name) && !(email && own[0].email) && !(phone && own[0].phone) ? own[0] : undefined);
    if (match) {
      for (const f of ['name', 'role', 'email', 'phone'] as ContactField[]) compare('contacts', s, match.id, f, match[f], c[f], f === 'name' ? 'Contact name' : LABEL[f]);
    } else {
      const list = pending.get(s.id) ?? [];
      if (!list.some(x => JSON.stringify(x) === JSON.stringify(c))) {
        list.push(c); pending.set(s.id, list);
        out.newContacts.push({ school: s.name ?? '', institution: s.id, data: c });
      }
      touched.add(s.id);
    }
  }
  out.unchanged = [...matched].filter(id => !touched.has(id)).length;
  return out;
}

export const preview = (rows: Row[]) => load().then(([s, c]) => plan(rows, s, c));

export function apply(rows: Row[], useFile: Set<string>, owner: string | null, by: string) {
  return exclusive(async () => {
    const [schools, contacts] = await load();
    const p = plan(rows, schools, contacts);
    const patches = new Map<string, { target: string; id: number; data: Record<string, string> }>();
    const set = (target: string, id: number, field: string, value: string) => {
      const k = `${target}:${id}`, e = patches.get(k) ?? { target, id, data: {} };
      e.data[field] = value; patches.set(k, e);
    };
    for (const f of p.fills) set(f.target, f.id, f.field, f.value);
    let replaced = 0;
    for (const c of p.conflicts) if (useFile.has(c.key)) { set(c.target, c.id, c.field, c.file); replaced++; }
    for (const e of patches.values()) await service('PATCH', `/items/${e.target}/${e.id}`, e.data);
    const fresh: (ContactData & { institution: number })[] = p.newContacts.map(c => ({ ...c.data, institution: c.institution }));
    let n = Math.max(0, ...schools.map(x => Number(x.code?.match(/^I-(\d+)$/)?.[1] ?? 0)));
    for (const a of p.add) {
      const inst = await service<{ id: number }>('POST', '/items/institutions', {
        ...a.data, code: `I-${String(++n).padStart(4, '0')}`, owner, stage: 'Research', priority: 'Unscored', source: `Excel upload by ${by}`,
      });
      fresh.push(...a.contacts.map(c => ({ ...c, institution: inst.id })));
    }
    if (fresh.length) await service('POST', '/items/contacts', fresh);
    return { added: p.add.length, contacts: fresh.length, filled: p.fills.length, replaced };
  });
}
