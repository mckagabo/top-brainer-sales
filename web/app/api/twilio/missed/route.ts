import twilio from 'twilio';
import { service } from '@/lib/directus';
import { resolveInbound } from '@/lib/routing';
import { verified, xml } from '@/lib/twilio';

export async function POST(req: Request) {
  const p = await verified(req);
  if (!p) return new Response('Forbidden', { status: 403 });
  const r = new twilio.twiml.VoiceResponse();
  if (p.DialCallStatus !== 'completed') {
    const { institution, userId: owner } = await resolveInbound(p.From, p.To);
    const now = new Date().toISOString();
    await service('POST', '/items/activities', { institution: institution?.id ?? null, agent: owner, channel: 'Call', direction: 'Inbound',
      outcome: 'Missed call', occurred_at: now, summary: `Missed call from ${p.From}`, source: 'Twilio' });
    await service('POST', '/items/tasks', { institution: institution?.id ?? null, owner, related_name: institution?.name ?? p.From,
      title: `Call back ${p.From} (missed call)`, priority: 'High', status: 'Open', due_date: now.slice(0, 10), approval_status: 'Not requested' });
    r.say('Thank you for calling TopBrainer. We are unable to answer right now and will call you back soon.');
  }
  r.hangup();
  return xml(r);
}
