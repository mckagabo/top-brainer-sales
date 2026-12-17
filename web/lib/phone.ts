import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
export const toE164 = (raw: string, country: string = 'CA') => {
  const p = parsePhoneNumberFromString(raw, country as CountryCode);
  return p?.isValid() ? p.number : null;
};
export const dialable = (e164: string) =>
  !/^\+1(900|976)/.test(e164) &&
  (process.env.ALLOWED_PREFIXES || '+1').split(',').some(p => e164.startsWith(p.trim()));
