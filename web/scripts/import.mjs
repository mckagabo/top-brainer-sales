// Imports the TopBrainer CRM workbook into Directus. Refuses to run on a non-empty database.
// Usage: npm run import -- "/path/to/CRM.xlsx"
import ExcelJS from 'exceljs';
const URL_ = process.env.DIRECTUS_URL;
const headers = { 'content-type': 'application/json', authorization: `Bearer ${process.env.DIRECTUS_SERVICE_TOKEN}` };
async function api(method, path, body) {
  const r = await fetch(URL_ + path, { method, headers, body: body && JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${t}`);
  return t ? JSON.parse(t).data : null;
}
const file = process.argv[2];
if (!file) throw new Error('Pass the path to the .xlsx file');
if ((await api('GET', '/items/institutions?limit=1')).length) throw new Error('institutions is not empty; refusing to import twice');

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(file);
const plain = (v) => {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map(t => t.text).join('');
    if ('text' in v) return plain(v.text);
    if ('result' in v) return plain(v.result);
  }
  return String(v).trim() || null;
};
const rows = (name) => {
  const out = []; let head;
  wb.getWorksheet(name).eachRow((row, n) => {
    const vals = row.values.slice(1);
    if (n === 1) { head = vals.map(plain); return; }
    const o = Object.fromEntries(head.map((h, i) => [h, plain(vals[i])]));
    if (Object.values(o).some(Boolean)) out.push(o);
  });
  return out;
};
const date = (v) => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const num = (v) => (v != null && !isNaN(v) ? Number(v) : null);
const location = (raw) => {
  if (!raw) return {};
  const m = raw.match(/^([^—(]+?)\s*(?:—\s*([^(]+?))?\s*(?:\((.+)\))?$/);
  if (!m) return { country: raw };
  const country = m[1] === 'United States' ? 'USA' : m[1];
  return { country, region: m[2] ?? null, city: m[3] ?? null };
};

const users = await api('GET', '/users?limit=-1&fields=id,email');
const id = (email) => users.find(u => u.email === email).id;
const owners = { Founder: id(process.env.ADMIN_EMAIL), Radhika: id(process.env.AGENT_EMAIL) };

const src = rows('Institutional prospects').filter(r => r['Prospect ID']);
const created = await api('POST', '/items/institutions', src.map(r => {
  const opt = r['Opt-out'];
  return {
    code: r['Prospect ID'], name: r['Institution'], ...location(r['Country / region']), website: r['Website'],
    existing_lms: r['Existing LMS'], use_case: r['Use case'], stage: r['Stage'], priority: r['Priority'],
    lead_score: num(r['Lead score (0–100)']), reply_status: r['Reply status'], last_contact: date(r['Last contact']),
    next_follow_up: date(r['Next follow-up']), next_action: r['Next action'], owner: owners[r['Owner']] ?? null,
    partner_id: r['Partner ID'], annual_value_usd: num(r['Annual value USD']), win_probability: num(r['Win probability']),
    notes: r['Notes / evidence'], source: r['Source'], email_thread_id: r['Email thread ID'], package: r['Potential package'],
    consent_basis: r['Outreach consent / basis'], opt_out_note: opt,
    opted_out: !!opt && /^(yes|true|opted)/i.test(opt), handoff_status: r['Handoff status'],
  };
}));
if (src.some(r => r['Opt-out'])) console.log('opt-out values:', src.filter(r => r['Opt-out']).map(r => `${r['Prospect ID']}: ${r['Opt-out']}`));
const byCode = Object.fromEntries(created.map(i => [i.code, i.id]));

const contacts = [];
for (const r of src) {
  const emails = (r['Contact email'] ?? '').split(/[;,\s]+/).filter(e => e.includes('@'));
  if (!emails.length && (r['Contact name'] || r['Contact role'])) emails.push(null);
  emails.forEach((email, i) => contacts.push({ institution: byCode[r['Prospect ID']], email,
    name: i ? null : r['Contact name'], role: i ? null : r['Contact role'] }));
}
await api('POST', '/items/contacts', contacts);

const acts = rows('Communication history').map(r => ({
  code: r['Activity ID'], institution: byCode[r['Record ID']] ?? null, channel: r['Channel'], direction: r['Direction'],
  occurred_at: date(r['Date']), summary: r['Summary'], email_thread_id: r['Email thread ID'], message_id: r['Message ID'], source: r['Source'] }));
await api('POST', '/items/activities', acts);

const tasks = rows('Tasks and follow-ups').map(r => ({
  code: r['Task ID'], institution: byCode[r['Record ID']] ?? null, owner: owners[r['Owner']] ?? null,
  related_name: r['Related name'], title: r['Action'], priority: r['Priority'], status: r['Status'], due_date: date(r['Due date']),
  approval_status: r['Approval status'], notes: r['Condition / notes'], draft: r['Draft / approval reference'] }));
await api('POST', '/items/tasks', tasks);

const terr = rows('Sales Territories').map(r => ({ representative: r['Representative'], territory: r['Territory'], scope: r['Scope'],
  status: r['Status'], approved_on: date(r['Approved on']), rules: r['Rules'] }));
await api('POST', '/items/territories', terr);
const packs = rows('Pricing').map(r => ({ name: r['Package'], annual_usd: num(r['Annual USD']), monthly_usd: num(r['Monthly USD']), scope: r['Scope'] }));
await api('POST', '/items/packages', packs);

console.log({ institutions: created.length, contacts: contacts.length, activities: acts.length, tasks: tasks.length, territories: terr.length, packages: packs.length });
