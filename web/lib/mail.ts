import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import nodemailer from 'nodemailer';
import MailComposer from 'nodemailer/lib/mail-composer';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { emailHtml, signatureText } from '@/lib/signature';

// No 'server-only' here: the reply checker also runs from instrumentation.ts. Never import this from a client component.

export class MailError extends Error {}
export type Mailbox = { id: number; user_id: string; address: string; password_enc: string; signature: string | null; logo: string | null; last_uid: number | null; uid_validity: string | null; last_checked: string | null; last_error: string | null };

function env(name: string) {
  if (process.env[name]) return process.env[name];
  try { return readFileSync(resolve(process.cwd(), '../.env'), 'utf8').match(new RegExp(`^${name}=(.+)$`, 'm'))?.[1].trim(); } catch { return undefined; }
}
function key() {
  const k = env('EMAIL_SECRET');
  if (!k) throw new MailError('EMAIL_SECRET is missing from .env.');
  return createHash('sha256').update(k).digest();
}
export function encrypt(text: string) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map(b => b.toString('base64')).join('.');
}
function decrypt(enc: string) {
  const [iv, tag, data] = enc.split('.').map(x => Buffer.from(x, 'base64'));
  const d = createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
}

async function db<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(env('DIRECTUS_URL') + path, {
    method, cache: 'no-store',
    headers: { authorization: `Bearer ${env('DIRECTUS_SERVICE_TOKEN')}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`Directus ${method} ${path.split('?')[0]}: ${r.status}`);
  return r.status === 204 ? (null as T) : (await r.json()).data;
}
const q = encodeURIComponent;

export async function mailboxOf(userId: string) {
  return (await db<Mailbox[]>('GET', `/items/mailboxes?filter[user_id][_eq]=${q(userId)}&limit=1`))[0] ?? null;
}

function smtp(user: string, pass: string) {
  const port = Number(env('SMTP_PORT') || 465);
  return nodemailer.createTransport({ host: env('SMTP_HOST') || 'smtp.hostinger.com', port, secure: port === 465,
    ...(env('MAIL_TEST') && { ignoreTLS: true }), auth: { user, pass }, connectionTimeout: 15_000, socketTimeout: 30_000 });
}
function imap(user: string, pass: string) {
  const port = Number(env('IMAP_PORT') || 993);
  const c = new ImapFlow({ host: env('IMAP_HOST') || 'imap.hostinger.com', port, secure: port === 993,
    ...(env('MAIL_TEST') && { doSTARTTLS: false }), auth: { user, pass }, logger: false, socketTimeout: 60_000 });
  c.on('error', () => {}); // failures surface on the awaited call; without this a dropped socket would crash the app
  return c;
}

export async function connectMailbox(userId: string, address: string, password: string, signature: string) {
  const t = smtp(address, password);
  try { await t.verify(); } catch (e) {
    throw new MailError((e as any).code === 'EAUTH' ? 'Hostinger didn’t accept that email address and password.' : 'Couldn’t reach the mail server to send. Try again.');
  } finally { t.close(); }
  const c = imap(address, password);
  let last = 0, validity = '';
  try {
    await c.connect();
    const st = await c.status('INBOX', { uidNext: true, uidValidity: true });
    last = (st.uidNext ?? 1) - 1; validity = String(st.uidValidity ?? '');
  } catch { throw new MailError('Sending works, but the app couldn’t open the inbox to read replies. Check the password and try again.'); }
  finally { await c.logout().catch(() => {}); }
  const old = await mailboxOf(userId);
  const same = old?.address === address;
  const data = { user_id: userId, address, password_enc: encrypt(password), signature, last_error: null, ...(!same && { last_uid: last, uid_validity: validity }) };
  if (old) await db('PATCH', `/items/mailboxes/${old.id}`, data); else await db('POST', '/items/mailboxes', data);
}

/** Colleagues who have connected a mailbox, offered as one-click Cc. */
export async function teammates(userId: string) {
  const [boxes, users] = await Promise.all([
    db<{ user_id: string; address: string }[]>('GET', `/items/mailboxes?fields=user_id,address&filter[user_id][_neq]=${q(userId)}&limit=-1`),
    db<{ id: string; first_name: string | null }[]>('GET', '/users?fields=id,first_name&filter[status][_eq]=active&limit=-1'),
  ]);
  return boxes.flatMap(b => { const u = users.find(x => x.id === b.user_id); return u ? [{ name: u.first_name || b.address, address: b.address }] : []; });
}

export async function disconnectMailbox(userId: string) {
  const m = await mailboxOf(userId);
  if (m) await db('DELETE', `/items/mailboxes/${m.id}`);
}
export async function saveSignature(userId: string, signature: string) {
  const m = await mailboxOf(userId);
  if (m) await db('PATCH', `/items/mailboxes/${m.id}`, { signature });
}

export async function saveLogo(userId: string, logo: string | null) {
  const m = await mailboxOf(userId);
  if (!m) throw new MailError('Connect your email first.');
  if (logo !== null) {
    const hit = logo.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+=*)$/);
    const bytes = hit ? Buffer.from(hit[2], 'base64') : null;
    const ok = bytes && (hit![1] === 'png' ? bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) : bytes[0] === 0xff && bytes[1] === 0xd8);
    if (!ok) throw new MailError('The logo has to be a PNG or JPG picture.');
    if (bytes!.length > 500_000) throw new MailError('That picture is too big. Use one under 500 KB.');
  }
  await db('PATCH', `/items/mailboxes/${m.id}`, { logo });
}

function content(m: Mailbox, body: string) {
  const sig = m.signature ?? '', logo = m.logo?.match(/^data:image\/(png|jpeg);base64,(.+)$/);
  return {
    text: sig ? `${body}\n\n${signatureText(sig)}` : body,
    html: emailHtml(body, sig, logo ? 'cid:signature-logo' : null),
    ...(logo && { attachments: [{ filename: `logo.${logo[1] === 'png' ? 'png' : 'jpg'}`, content: Buffer.from(logo[2], 'base64'), contentType: `image/${logo[1]}`, cid: 'signature-logo', contentDisposition: 'inline' as const }] }),
  };
}

const DAILY_LIMIT = 50;

/** Sends one email from the person's own mailbox and writes it into the prospect's history. The caller has already checked access. */
export async function sendToContact(user: { id: string; first_name: string | null }, institution: number, contactId: number, subject: string, body: string, ccText = '', bccText = '', draftId: number | null = null) {
  const m = await mailboxOf(user.id);
  if (!m) throw new MailError('Connect your email first: open “My email” in the top menu.');
  subject = subject.replace(/[\r\n]+/g, ' ').trim(); body = body.trim();
  if (!subject || !body) throw new MailError('Write a subject and a message first.');
  const [contact] = await db<{ email: string | null }[]>('GET', `/items/contacts?fields=email&filter[id][_eq]=${contactId}&filter[institution][_eq]=${institution}`);
  const to = contact?.email?.trim();
  if (!to || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)) throw new MailError('That contact doesn’t have one valid email address.');
  const list = (label: string, text: string, taken: string[]) => {
    const out = [...new Set(text.split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(Boolean))].filter(x => !taken.includes(x));
    const bad = out.find(x => !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(x));
    if (bad) throw new MailError(`“${bad}” in ${label} isn’t a valid email address.`);
    if (out.length > 15) throw new MailError(`You can put up to 15 people in ${label}.`);
    return out;
  };
  const cc = list('Cc', ccText, [to.toLowerCase()]);
  const bcc = list('Bcc', bccText, [to.toLowerCase(), ...cc]);
  const inst = await db<{ opted_out: boolean | null; stage: string | null }>('GET', `/items/institutions/${institution}?fields=opted_out,stage`);
  if (inst.opted_out) throw new MailError('This prospect asked not to be contacted.');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const [{ count }] = await db<any[]>('GET', `/items/activities?aggregate[count]=*&filter[agent][_eq]=${q(user.id)}&filter[source][_eq]=${q('App email')}&filter[direction][_eq]=Outbound&filter[occurred_at][_gte]=${today.toISOString()}`);
  if (Number(count) >= DAILY_LIMIT) throw new MailError(`You’ve sent ${DAILY_LIMIT} emails today. That’s the daily limit, so your address doesn’t get marked as spam.`);
  // a "Re:" continues the last conversation with this prospect
  let inReplyTo: string | undefined;
  if (/^re\s*:/i.test(subject)) {
    const [last] = await db<{ message_id: string }[]>('GET', `/items/activities?fields=message_id&filter[institution][_eq]=${institution}&filter[channel][_eq]=Email&filter[message_id][_nnull]=true&sort=-id&limit=1`);
    inReplyTo = last?.message_id;
  }
  const messageId = `<${randomBytes(16).toString('hex')}@${m.address.split('@')[1]}>`;
  const message = { from: { name: user.first_name ? `${user.first_name} from TopBrainer` : 'TopBrainer', address: m.address }, to, subject, messageId, ...(cc.length && { cc }), ...(bcc.length && { bcc }),
    ...content(m, body), ...(inReplyTo && { inReplyTo, references: inReplyTo }) };
  const pass = decrypt(m.password_enc), t = smtp(m.address, pass);
  try { await t.sendMail(message); } catch (e) {
    console.error('send failed', (e as any).code, (e as any).responseCode);
    throw new MailError((e as any).code === 'EAUTH' ? 'Hostinger refused your mailbox password. Connect your email again in “My email”.' : 'The email was not sent: the mail server didn’t accept it. Check the address and try again.');
  } finally { t.close(); }
  // which template the draft was written from, for the Dashboard
  let template: number | null = null;
  if (draftId) try {
    const [d] = await db<{ template: number | null }[]>('GET', `/items/ai_drafts?fields=template&filter[id][_eq]=${draftId}&filter[institution][_eq]=${institution}&filter[kind][_eq]=email`);
    template = d?.template ?? null;
  } catch (e) { console.error('could not read the draft template', (e as Error).message); }
  await db('POST', '/items/activities', { template, institution, agent: user.id, channel: 'Email', direction: 'Outbound', outcome: 'Sent', occurred_at: new Date().toISOString(),
    message_id: messageId, source: 'App email', summary: `To: ${to}${cc.length ? `\nCc: ${cc.join(', ')}` : ''}${bcc.length ? `\nBcc: ${bcc.join(', ')}` : ''}\nSubject: ${subject}\n\n${body}` });
  await db('PATCH', `/items/institutions/${institution}`, { last_contact: new Date().toISOString().slice(0, 10),
    ...(['Research', 'Qualified', 'Draft ready', null].includes(inst.stage) && { stage: 'Outreach sent' }) });
  // the assistant's draft has been used, so it shouldn't be waiting in the form next time
  if (draftId) try {
    const used = await db<{ id: number }[]>('GET', `/items/ai_drafts?fields=id&filter[institution][_eq]=${institution}&filter[kind][_eq]=email&filter[id][_lte]=${draftId}&limit=-1`);
    if (used.length) await db('PATCH', '/items/ai_drafts', { keys: used.map(d => d.id), data: { kind: 'email_sent' } });
  } catch (e) { console.error('could not mark draft as sent', (e as Error).message); }
  // copy into the Sent folder so it also shows in webmail; the email is already gone, so this is best effort
  const c = imap(m.address, pass);
  try {
    await c.connect();
    const sent = (await c.list()).find(b => b.specialUse === '\\Sent' || /(^|\.)sent/i.test(b.path));
    if (sent) await c.append(sent.path, await new MailComposer(message).compile().build(), ['\\Seen']);
  } catch (e) { console.error('could not copy to Sent', (e as Error).message); }
  finally { await c.logout().catch(() => {}); }
  return to;
}

export async function sendTest(userId: string) {
  const m = await mailboxOf(userId);
  if (!m) throw new MailError('Connect your email first.');
  const t = smtp(m.address, decrypt(m.password_enc));
  try {
    await t.sendMail({ from: m.address, to: m.address, subject: 'Test from TopBrainer Sales', ...content(m, 'If you can read this, sending works.') });
  } catch { throw new MailError('The test email was not sent. Check the password and try again.'); }
  finally { t.close(); }
  return m.address;
}

// ---- replies

const newText = (text: string) => {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    if (/^\s*>/.test(line) || /^\s*(On .+wrote:|Le .+a écrit\s*:|-{2,}\s*(Original Message|Message d'origine)|From:\s.+|De\s*:\s.+|_{10,})/i.test(line)) break;
    out.push(line);
  }
  return out.join('\n').trim();
};

async function record(m: Mailbox, admin: boolean, source: Buffer) {
  const p = await simpleParser(source);
  const from = p.from?.value[0]?.address?.toLowerCase();
  if (!from || from === m.address.toLowerCase()) return;
  const id = p.messageId || `<${createHash('sha256').update(source).digest('hex')}@no-id>`;
  const seen = await db<unknown[]>('GET', `/items/activities?fields=id&filter[message_id][_eq]=${q(id)}&limit=1`);
  if (seen.length) return;
  const bounce = /^(mailer-daemon|postmaster)@/.test(from);
  const auto = !bounce && (/auto-(replied|generated)/i.test(String(p.headers.get('auto-submitted') ?? '')) || /^(automatic reply|auto(matic)?[- ]?reply|out of office|réponse automatique)/i.test(p.subject ?? ''));
  const refs = [p.inReplyTo, ...[p.references ?? []].flat()].filter(Boolean) as string[];
  if (bounce) refs.push(...(source.toString('utf8').match(/<[a-f0-9]{32}@[^>\s]+>/g) ?? []));
  let institution: number | null = null;
  if (refs.length) {
    const [hit] = await db<{ institution: number }[]>('GET', `/items/activities?fields=institution&filter[agent][_eq]=${q(m.user_id)}&filter[direction][_eq]=Outbound&filter[message_id][_in]=${q(refs.slice(0, 30).join(','))}&limit=1`);
    institution = hit?.institution ?? null;
  }
  if (!institution && !bounce) {
    const owned = admin ? '' : `&filter[institution][owner][_eq]=${q(m.user_id)}`;
    const hits = await db<{ institution: number; email: string }[]>('GET', `/items/contacts?fields=institution,email&filter[email][_icontains]=${q(from)}${owned}&limit=20`);
    const ids = [...new Set(hits.filter(h => h.email.trim().toLowerCase() === from).map(h => h.institution))];
    if (ids.length === 1) institution = ids[0];
  }
  if (!institution) return; // not about a prospect: the app keeps nothing from it
  const inst = await db<{ name: string; owner: string | null; stage: string | null }>('GET', `/items/institutions/${institution}?fields=name,owner,stage`);
  const text = newText(p.text ?? '').slice(0, 8000);
  const outcome = bounce ? 'Bounced' : auto ? 'Automatic reply' : 'Replied';
  await db('POST', '/items/activities', { institution, agent: m.user_id, channel: 'Email', direction: 'Inbound', outcome, message_id: id, source: 'App email',
    occurred_at: (p.date ?? new Date()).toISOString(), summary: `From: ${from}\nSubject: ${p.subject ?? ''}\n\n${bounce ? (p.text ?? '').trim().slice(0, 1500) : text}` });
  if (auto) return;
  const early = ['Research', 'Qualified', 'Draft ready', 'Outreach sent', null].includes(inst.stage);
  if (early) await db('PATCH', `/items/institutions/${institution}`, { stage: bounce ? 'Bounced' : 'Replied' });
  const stop = !bounce && /unsubscribe|remove me|stop (emailing|contacting)|désabonn|désinscri/i.test(text);
  await db('POST', '/items/tasks', { institution, owner: inst.owner ?? m.user_id, related_name: inst.name, priority: 'High', status: 'Open', approval_status: 'Not requested',
    due_date: new Date().toLocaleDateString('en-CA'),
    title: bounce ? 'Email bounced: find another address' : stop ? 'They may want to unsubscribe: read their reply' : 'They replied: read and answer' });
}

let running: Promise<void> | null = null;
export function checkReplies() {
  running ??= (async () => {
    const boxes = await db<Mailbox[]>('GET', '/items/mailboxes?limit=-1');
    if (!boxes.length) return;
    const users = await db<any[]>('GET', '/users?fields=id,status,role.name,role.policies.policy.admin_access&limit=-1');
    for (const m of boxes) {
      const u = users.find(x => x.id === m.user_id);
      if (u?.status !== 'active') continue;
      const admin = u.role?.name === 'Administrator';
      const c = imap(m.address, decrypt(m.password_enc));
      try {
        await c.connect();
        const lock = await c.getMailboxLock('INBOX');
        const found: { uid: number; source: Buffer }[] = [];
        let validity = '', next = 1;
        try {
          const box = c.mailbox as any;
          validity = String(box.uidValidity); next = box.uidNext;
          let from = (m.last_uid ?? 0) + 1;
          if (m.uid_validity && m.uid_validity !== validity) from = next;
          if (from < next) {
            const uids = ((await c.search({ uid: `${from}:*` }, { uid: true })) || []).filter((x: number) => x >= from).sort((a: number, b: number) => a - b).slice(0, 100);
            if (uids.length) for await (const msg of c.fetch(uids.join(','), { uid: true, source: { maxLength: 2_000_000 } }, { uid: true }))
              if (msg.source) found.push({ uid: msg.uid, source: msg.source });
          }
        } finally { lock.release(); }
        for (const f of found.sort((a, b) => a.uid - b.uid)) await record(m, admin, f.source);
        const last = found.length ? Math.max(...found.map(f => f.uid)) : m.uid_validity !== validity ? next - 1 : m.last_uid;
        await db('PATCH', `/items/mailboxes/${m.id}`, { last_uid: last, uid_validity: validity, last_checked: new Date().toISOString(), last_error: null });
      } catch (e) {
        console.error('reply check failed for mailbox', m.id, (e as Error).message);
        await db('PATCH', `/items/mailboxes/${m.id}`, { last_error: (e as any).authenticationFailed ? 'Hostinger refused the password. Connect again.' : 'Couldn’t read the inbox on the last try.' }).catch(() => {});
      } finally { await c.logout().catch(() => {}); }
    }
  })().finally(() => { running = null; });
  return running;
}

// ---- emails from the app itself: invites and password links

type AppMail = { id: number; address: string; from_name: string | null; host: string; port: number; password_enc: string };
async function appMail() {
  return (await db<AppMail[]>('GET', '/items/app_mail?sort=id&limit=1'))[0] ?? null;
}
function appSmtp(host: string, port: number, user: string, pass: string) {
  return nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 15_000, socketTimeout: 30_000,
    ...(env('MAIL_TEST') ? { ignoreTLS: true } : { requireTLS: port !== 465 }) });
}

/** For the settings screen. The password never leaves the server. */
export async function appMailSettings(adminId: string) {
  const [s, own] = await Promise.all([appMail(), mailboxOf(adminId)]);
  return { saved: s && { address: s.address, fromName: s.from_name ?? '', host: s.host, port: s.port }, own: own?.address ?? null };
}

export async function saveAppMail(input: { address: string; fromName: string; host: string; port: number; password: string }) {
  const address = input.address.trim().toLowerCase(), host = input.host.trim().toLowerCase(), port = input.port;
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(address)) throw new MailError('Enter a valid email address.');
  if (!/^[a-z0-9.-]+$/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535) throw new MailError('Check the mail server and the port.');
  const old = await appMail();
  let pass = input.password;
  if (!pass) {
    // the saved password is only ever reused with the same address and server
    if (!old || old.address !== address || old.host !== host || old.port !== port) throw new MailError('Enter the password for this email address.');
    pass = decrypt(old.password_enc);
  }
  const t = appSmtp(host, port, address, pass);
  try { await t.verify(); } catch (e) {
    throw new MailError((e as any).code === 'EAUTH' ? 'The mail server didn’t accept that email address and password.' : 'Couldn’t reach that mail server. Check the server name and port.');
  } finally { t.close(); }
  const data = { address, host, port, from_name: input.fromName.replace(/[\r\n]+/g, ' ').trim().slice(0, 100) || 'TopBrainer', password_enc: encrypt(pass) };
  if (old) await db('PATCH', `/items/app_mail/${old.id}`, data); else await db('POST', '/items/app_mail', data);
}

export async function removeAppMail() {
  const old = await appMail();
  if (old) await db('DELETE', `/items/app_mail/${old.id}`);
}

/** Sends from the address in Email settings, or from the admin's own connected mailbox if none is set. */
async function sendAsApp(adminId: string, message: { to: string; subject: string; text: string; html: string }) {
  const s = await appMail();
  let t, from;
  if (s) { t = appSmtp(s.host, s.port, s.address, decrypt(s.password_enc)); from = { name: s.from_name || 'TopBrainer', address: s.address }; }
  else {
    const m = await mailboxOf(adminId);
    if (!m) throw new MailError('no email address is set up to send from');
    t = smtp(m.address, decrypt(m.password_enc)); from = { name: 'TopBrainer', address: m.address };
  }
  try { await t.sendMail({ from, ...message }); } catch (e) {
    console.error('app email failed', (e as any).code, (e as any).responseCode);
    throw new MailError((e as any).code === 'EAUTH' ? `the mail server refused the password for ${from.address}` : 'the mail server didn’t accept it');
  } finally { t.close(); }
  return from.address;
}

export async function sendAppTest(adminId: string, to: string) {
  return sendAsApp(adminId, { to, subject: 'Test from TopBrainer Sales', text: 'If you can read this, invite emails will work.', html: '<p>If you can read this, invite emails will work.</p>' });
}

const esc = (x: string) => x.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export async function sendAccessEmail(adminId: string, person: { name: string; email: string; reset: boolean }, link: string) {
  const subject = person.reset ? 'Choose a new password for TopBrainer Sales' : 'You’re invited to TopBrainer Sales';
  const intro = person.reset ? 'Use the button below to choose a new password for TopBrainer Sales.' : 'You’ve been invited to TopBrainer Sales, where our team finds, calls and emails prospects. Choose your password to get started.';
  const label = person.reset ? 'Choose a new password' : 'Accept the invite';
  const note = `The link works once, for 3 days. After that, sign in with ${person.email} and your password. If you weren’t expecting this, you can ignore this email.`;
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#050505;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#050505;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td align="center" style="padding-bottom:24px;">
<div style="font-size:9px;font-weight:700;letter-spacing:5px;color:#6b7280;">TOP</div>
<div style="font-size:26px;font-weight:800;color:#ffffff;">BRAINER</div>
<div style="font-size:11px;color:#d1d5db;letter-spacing:1px;margin-top:4px;">Wisdom That <strong>Works</strong><span style="color:#22c55e;">.</span></div></td></tr>
<tr><td style="background:#ffffff;border-radius:28px;border-top:5px solid #22c55e;padding:36px;">
<h1 style="margin:0 0 20px;color:#0f172a;font-size:25px;line-height:1.25;text-align:center;">${esc(subject)}</h1>
<p style="color:#334155;font-size:16px;line-height:1.7;">Hi ${esc(person.name)},</p>
<p style="color:#334155;font-size:16px;line-height:1.7;">${esc(intro)}</p>
<p style="text-align:center;margin:28px 0;"><a href="${esc(link)}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;padding:14px 28px;border-radius:999px;">${esc(label)}</a></p>
<p style="color:#64748b;font-size:12px;line-height:1.6;text-align:center;">If the button doesn’t work, open this link:<br><a href="${esc(link)}" style="color:#16a34a;word-break:break-all;">${esc(link)}</a></p>
<p style="color:#6b7280;font-size:13px;line-height:1.6;margin-bottom:0;">${esc(note)}</p>
</td></tr></table></td></tr></table></body></html>`;
  return sendAsApp(adminId, { to: person.email, subject, html, text: `Hi ${person.name},\n\n${intro}\n\n${link}\n\n${note}` });
}
