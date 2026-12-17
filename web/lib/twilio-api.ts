import 'server-only';
import { service } from '@/lib/directus';

class TwilioError extends Error { name = 'TwilioError'; }

async function twilio(path: string, form?: Record<string, string>) {
  const e = process.env;
  const r = await fetch(`${e.TWILIO_API_BASE || 'https://api.twilio.com'}/2010-04-01/Accounts/${e.TWILIO_ACCOUNT_SID}${path}`, {
    method: form ? 'POST' : 'GET', cache: 'no-store',
    headers: { authorization: 'Basic ' + Buffer.from(`${e.TWILIO_API_KEY_SID}:${e.TWILIO_API_KEY_SECRET}`).toString('base64') },
    body: form && new URLSearchParams(form),
  });
  const data = await r.json();
  if (!r.ok) throw new TwilioError(`Twilio says: ${data.message ?? r.status}`);
  return data;
}

export const voiceUrl = () => `${process.env.PUBLIC_URL}/api/twilio/voice`;

export type TwilioNumber = { sid: string; phone_number: string; friendly_name: string; voice_url: string | null; capabilities: { voice: boolean } };
export const ownedNumbers = async (): Promise<TwilioNumber[]> => (await twilio('/IncomingPhoneNumbers.json?PageSize=1000')).incoming_phone_numbers;

/** Adds numbers that exist in Twilio but not in our table. Never removes or reassigns anything. */
export async function syncNumbers() {
  const owned = (await ownedNumbers()).filter(n => n.capabilities.voice);
  const known = new Set((await service<{ e164: string }[]>('GET', '/items/phone_numbers?fields=e164&limit=-1')).map(n => n.e164));
  for (const n of owned) if (!known.has(n.phone_number)) await service('POST', '/items/phone_numbers', { e164: n.phone_number, twilio_sid: n.sid });
  return owned.length;
}

export async function connectNumber(sid: string) {
  if (!/^PN\w+$/.test(sid)) throw new TwilioError('Invalid number.');
  if (!process.env.PUBLIC_URL) throw new TwilioError('PUBLIC_URL is not set, so Twilio has no address to send calls to.');
  await twilio(`/IncomingPhoneNumbers/${sid}.json`, { VoiceUrl: voiceUrl(), VoiceMethod: 'POST' });
}

export async function availableNumbers(country: 'CA' | 'US', areaCode: string) {
  const q = new URLSearchParams({ VoiceEnabled: 'true', PageSize: '10', ...(areaCode && { AreaCode: areaCode }) });
  return (await twilio(`/AvailablePhoneNumbers/${country}/Local.json?${q}`)).available_phone_numbers as { phone_number: string; friendly_name: string; locality: string | null; region: string | null }[];
}

export async function buyNumber(e164: string, assignTo: string | null) {
  if (!process.env.PUBLIC_URL) throw new TwilioError('PUBLIC_URL is not set, so the new number could not receive calls.');
  const n = await twilio('/IncomingPhoneNumbers.json', { PhoneNumber: e164, VoiceUrl: voiceUrl(), VoiceMethod: 'POST' });
  await service('POST', '/items/phone_numbers', { e164: n.phone_number, twilio_sid: n.sid, assigned_to: assignTo });
}
