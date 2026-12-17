// One webhook for both directions: the TwiML App (outbound) and the phone number (inbound).
import twilio from 'twilio';
import { service } from '@/lib/directus';
import { callerIdFor, resolveInbound } from '@/lib/routing';
import { dialable } from '@/lib/phone';
import { identityFor, userIdFor, verified, xml } from '@/lib/twilio';

const { VoiceResponse } = twilio.twiml;
const refuse = (message: string) => { const r = new VoiceResponse(); r.say(message); r.hangup(); return xml(r); };

export async function POST(req: Request) {
  const p = await verified(req);
  if (!p) return new Response('Forbidden', { status: 403 });
  const r = new VoiceResponse();

  if (p.From?.startsWith('client:')) {
    // The browser only names a prospect and contact; the number to dial comes from the database.
    const institution = Number(p.institutionId), contact = Number(p.contactId);
    if (!Number.isSafeInteger(institution) || !Number.isSafeInteger(contact)) return refuse('Invalid call request.');
    const q = new URLSearchParams({ fields: 'phone,institution.owner,institution.opted_out', 'filter[id][_eq]': String(contact), 'filter[institution][_eq]': String(institution) });
    const [c] = await service('GET', `/items/contacts?${q}`);
    const userId = userIdFor(p.From.slice(7));
    const [user] = await service('GET', `/users?fields=id,role.name&filter[id][_eq]=${encodeURIComponent(userId)}&filter[status][_eq]=active`);
    if (!c || !user || (user.role?.name !== 'Administrator' && c.institution.owner !== user.id)) return refuse('You do not have access to this prospect.');
    if (c.institution.opted_out) return refuse('This prospect has asked not to be called.');
    if (!c.phone || !dialable(c.phone)) return refuse('This phone number is not allowed.');
    r.dial({ callerId: await callerIdFor(user.id), answerOnBridge: true }).number(c.phone);
    return xml(r);
  }

  const { institution, userId } = await resolveInbound(p.From, p.To);
  if (!userId) return refuse('Thank you for calling TopBrainer. Please try again later.');
  const dial = r.dial({ timeout: 25, answerOnBridge: true, action: `${process.env.PUBLIC_URL}/api/twilio/missed`, method: 'POST' });
  const client = dial.client();
  client.identity(identityFor(userId));
  if (institution) {
    client.parameter({ name: 'institutionId', value: String(institution.id) });
    client.parameter({ name: 'label', value: institution.name });
  }
  return xml(r);
}
