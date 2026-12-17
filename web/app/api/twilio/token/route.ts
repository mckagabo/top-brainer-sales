import { cookies } from 'next/headers';
import twilio from 'twilio';
import { COOKIE, currentUser } from '@/lib/directus';
import { configured, identityFor } from '@/lib/twilio';

export async function GET() {
  if (!(await cookies()).get(COOKIE)) return Response.json({ error: 'Not signed in' }, { status: 401 });
  const user = await currentUser();
  if (!configured()) return Response.json({ configured: false });
  const { AccessToken } = twilio.jwt;
  const t = new AccessToken(process.env.TWILIO_ACCOUNT_SID!, process.env.TWILIO_API_KEY_SID!, process.env.TWILIO_API_KEY_SECRET!,
    { identity: identityFor(user.id), ttl: 3600 });
  t.addGrant(new AccessToken.VoiceGrant({ outgoingApplicationSid: process.env.TWILIO_TWIML_APP_SID, incomingAllow: true }));
  return Response.json({ configured: true, token: t.toJwt() });
}
