// Creates tables, the Sales Agent role and its permissions. Safe to re-run.
const URL_ = process.env.DIRECTUS_URL;
let token;
async function api(method, path, body) {
  const r = await fetch(URL_ + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${t}`);
  return t ? JSON.parse(t).data : null;
}
token = (await api('POST', '/auth/login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })).access_token;

const str = (field, extra = {}) => ({ field, type: 'string', schema: extra, meta: { interface: 'input' } });
const txt = (field) => ({ field, type: 'text', schema: {}, meta: { interface: 'input-multiline' } });
const num = (field, type = 'integer') => ({ field, type, schema: {}, meta: { interface: 'input' } });
const date = (field) => ({ field, type: 'date', schema: {}, meta: { interface: 'datetime' } });
const bool = (field) => ({ field, type: 'boolean', schema: { default_value: false }, meta: { interface: 'boolean' } });
const pick = (field, list) => ({ field, type: 'string', schema: {}, meta: { interface: 'select-dropdown',
  options: { allowOther: true, choices: list.map(v => ({ text: v, value: v })) } } });
const m2o = (field, type = 'integer') => ({ field, type, schema: {}, meta: { interface: 'select-dropdown-m2o', special: ['m2o'] } });

const collections = {
  institutions: { icon: 'school', fields: [
    str('code', { is_unique: true }), str('name'), str('country'), str('region'), str('city'), txt('website'),
    txt('existing_lms'), txt('use_case'),
    pick('stage', ['Research','Qualified','Draft ready','Outreach sent','Replied','Discovery','Pilot','Supplier registration','Proposal','Negotiation','Won','Onboarding','Active customer','Not now','Lost','Bounced']),
    pick('priority', ['High','Medium','Low','Unscored']), num('lead_score'), txt('reply_status'),
    date('last_contact'), date('next_follow_up'), txt('next_action'), m2o('owner', 'uuid'),
    str('partner_id'), num('annual_value_usd', 'float'), num('win_probability', 'float'),
    txt('notes'), txt('source'), txt('email_thread_id'), txt('package'), txt('consent_basis'),
    bool('opted_out'), txt('opt_out_note'), txt('handoff_status') ] },
  contacts: { icon: 'person', fields: [ m2o('institution'), str('name'), txt('role'), str('email'), str('phone') ] },
  activities: { icon: 'history', fields: [ str('code'), m2o('institution'), m2o('agent', 'uuid'),
    pick('channel', ['Call','Email','Meeting','LinkedIn','Telegram','WhatsApp','Discussion','Other']),
    pick('direction', ['Inbound','Outbound','Both']), str('outcome'),
    { field: 'occurred_at', type: 'timestamp', schema: {}, meta: { interface: 'datetime' } },
    num('duration_seconds'), txt('summary'), txt('email_thread_id'), txt('message_id'), txt('source') ] },
  tasks: { icon: 'task_alt', fields: [ str('code'), m2o('institution'), m2o('owner', 'uuid'), txt('related_name'), txt('title'),
    pick('priority', ['High','Medium','Low']), pick('status', ['Open','In progress','Waiting','Done','Cancelled']),
    date('due_date'), pick('approval_status', ['Not requested','Pending','Approved','Rejected','Sent']), txt('notes'), txt('draft') ] },
  territories: { icon: 'map', fields: [ str('representative'), str('territory'), txt('scope'), txt('status'), date('approved_on'), txt('rules') ] },
  phone_numbers: { icon: 'call', fields: [ str('e164', { is_unique: true }), str('twilio_sid', { is_unique: true }), str('label'), m2o('assigned_to', 'uuid') ] },
  invites: { icon: 'mail', fields: [ m2o('user', 'uuid'), str('token_hash'),
    { field: 'expires_at', type: 'timestamp', schema: {}, meta: { interface: 'datetime' } } ] },
  ai_drafts: { icon: 'auto_awesome', fields: [ m2o('institution'), m2o('author', 'uuid'), str('kind'), str('language'), txt('subject'), txt('body') ] },
  candidates: { icon: 'travel_explore', fields: [ str('name'), txt('address'), str('phone'), txt('website'), txt('category'), str('country'), str('fit'), txt('why'), txt('query'), str('status') ] },
  mailboxes: { icon: 'mail', fields: [ str('user_id'), str('address'), txt('password_enc'), txt('signature'), num('last_uid'), str('uid_validity'),
    { field: 'last_checked', type: 'timestamp', schema: {}, meta: { interface: 'datetime' } }, txt('last_error') ] },
  templates: { icon: 'description', fields: [ str('name'), str('kind'), str('mode'), txt('body'), m2o('owner', 'uuid'), bool('shared'), bool('archived') ] },
  template_defaults: { icon: 'star', fields: [ str('user_id'), str('kind'), num('template') ] },
  search_countries: { icon: 'public', fields: [ str('name') ] },
  app_mail: { icon: 'outgoing_mail', fields: [ str('address'), str('from_name'), str('host'), num('port'), txt('password_enc') ] },
  search_access: { icon: 'manage_search', fields: [ str('user_id'), bool('enabled'), num('daily_limit'), num('untouched_cap') ] },
  search_log: { icon: 'history', fields: [ str('user_id'), { field: 'searched_at', type: 'timestamp', schema: {}, meta: { interface: 'datetime' } } ] },
  languages: { icon: 'translate', fields: [ str('name'), str('prompt') ] },
  presence: { icon: 'sensors', fields: [ str('user_id'), { field: 'last_seen', type: 'timestamp', schema: {}, meta: { interface: 'datetime' } } ] },
  packages: { icon: 'sell', fields: [ str('name'), num('annual_usd', 'float'), num('monthly_usd', 'float'), txt('scope') ] },
};

const existing = new Set((await api('GET', '/collections')).map(c => c.collection));
for (const [name, c] of Object.entries(collections)) {
  if (existing.has(name)) continue;
  await api('POST', '/collections', { collection: name, meta: { icon: c.icon }, schema: {}, fields: [
    { field: 'id', type: 'integer', schema: { is_primary_key: true, has_auto_increment: true }, meta: { hidden: true } },
    ...c.fields ] });
  console.log('created', name);
}
if (!(await api('GET', '/fields/contacts')).some(f => f.field === 'linkedin')) {
  await api('POST', '/fields/contacts', txt('linkedin'));
  console.log('added contacts.linkedin');
}
if (!(await api('GET', '/fields/mailboxes')).some(f => f.field === 'logo')) {
  await api('POST', '/fields/mailboxes', txt('logo'));
  console.log('added mailboxes.logo');
}
if (!(await api('GET', '/fields/contacts')).some(f => f.field === 'is_main')) {
  await api('POST', '/fields/contacts', bool('is_main'));
  console.log('added contacts.is_main');
}
for (const c of ['ai_drafts', 'activities']) {
  if ((await api('GET', `/fields/${c}`)).some(f => f.field === 'template')) continue;
  await api('POST', `/fields/${c}`, num('template'));
  console.log(`added ${c}.template`);
}
for (const [c, field] of [['institutions', 'added_by'], ['candidates', 'user_id']]) {
  if ((await api('GET', `/fields/${c}`)).some(f => f.field === field)) continue;
  await api('POST', `/fields/${c}`, str(field));
  console.log(`added ${c}.${field}`);
}
const rels = [
  ['contacts','institution','institutions'], ['activities','institution','institutions'], ['tasks','institution','institutions'],
  ['institutions','owner','directus_users'], ['activities','agent','directus_users'], ['tasks','owner','directus_users'],
  ['ai_drafts','institution','institutions'], ['ai_drafts','author','directus_users'],
  ['templates','owner','directus_users'],
  ['phone_numbers','assigned_to','directus_users'], ['invites','user','directus_users'],
];
const haveRels = new Set((await api('GET', '/relations')).map(r => `${r.collection}.${r.field}`));
for (const [collection, field, related_collection] of rels) {
  if (haveRels.has(`${collection}.${field}`)) continue;
  await api('POST', '/relations', { collection, field, related_collection, schema: { on_delete: 'SET NULL' } });
}

let [policy] = await api('GET', '/policies?filter[name][_eq]=Sales%20Agent');
policy ??= await api('POST', '/policies', { name: 'Sales Agent', app_access: false, admin_access: false });
let [role] = await api('GET', '/roles?filter[name][_eq]=Sales%20Agent');
role ??= await api('POST', '/roles', { name: 'Sales Agent', policies: [{ policy: policy.id }] });

// Agents read only what they own. All writes go through the web app, after an ownership check.
const mine = { owner: { _eq: '$CURRENT_USER' } };
const rules = { institutions: mine, tasks: mine, contacts: { institution: mine }, activities: { institution: mine }, ai_drafts: { institution: mine }, packages: {} };
const havePerms = await api('GET', `/permissions?filter[policy][_eq]=${policy.id}&limit=-1`);
for (const [collection, permissions] of Object.entries(rules)) {
  if (havePerms.some(p => p.collection === collection && p.action === 'read')) continue;
  await api('POST', '/permissions', { policy: policy.id, collection, action: 'read', fields: ['*'], permissions });
}

if (!havePerms.some(p => p.collection === 'directus_users' && p.action === 'read'))
  await api('POST', '/permissions', { policy: policy.id, collection: 'directus_users', action: 'read', fields: ['id', 'first_name', 'email'], permissions: { id: { _eq: '$CURRENT_USER' } } });

const users = await api('GET', '/users?limit=-1&fields=id,email');
// A demo agent for local development, only when both values are set. Leave them out in production.
if (process.env.AGENT_EMAIL && process.env.AGENT_PASSWORD && !users.some(u => u.email === process.env.AGENT_EMAIL))
  await api('POST', '/users', { email: process.env.AGENT_EMAIL, password: process.env.AGENT_PASSWORD, first_name: 'Radhika', role: role.id });
if (!users.some(u => u.email === 'web-service@example.com')) {
  const [admin] = await api('GET', '/roles?filter[name][_eq]=Administrator');
  await api('POST', '/users', { email: 'web-service@example.com', first_name: 'Web app service', role: admin.id, token: process.env.DIRECTUS_SERVICE_TOKEN });
}
const me = await api('GET', '/users/me?fields=id,first_name');
if (!me.first_name || me.first_name === 'Admin') await api('PATCH', '/users/me', { first_name: 'Cedric' });
console.log('setup done');
