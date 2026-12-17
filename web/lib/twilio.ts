import 'server-only';
import twilio from 'twilio';

export const configured = () =>
  ['TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN','TWILIO_API_KEY_SID','TWILIO_API_KEY_SECRET','TWILIO_TWIML_APP_SID','TWILIO_CALLER_ID','PUBLIC_URL']
    .every(k => process.env[k]);

export const identityFor = (userId: string) => userId.replaceAll('-', '_');
export const userIdFor = (identity: string) => identity.replaceAll('_', '-');

/** Returns the webhook's form fields, or null if the request was not signed by Twilio. */
export async function verified(req: Request) {
  const token = process.env.TWILIO_AUTH_TOKEN, base = process.env.PUBLIC_URL;
  if (!token || !base) return null;
  const params = Object.fromEntries(new URLSearchParams(await req.text()));
  const u = new URL(req.url);
  const ok = twilio.validateRequest(token, req.headers.get('x-twilio-signature') ?? '', base + u.pathname + u.search, params);
  return ok ? params : null;
}

export const xml = (r: { toString(): string }) => new Response(r.toString(), { headers: { 'content-type': 'text/xml' } });
