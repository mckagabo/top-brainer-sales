import 'server-only';
import { service } from '@/lib/directus';

export type Language = { code: string; name: string; prompt: string; custom: boolean; id?: number };

export const BUILT_IN: Language[] = [
  { code: 'en', name: 'English', prompt: 'English' },
  { code: 'fr', name: 'French', prompt: 'French (Canadian)' },
  { code: 'pt', name: 'Portuguese (Brazil)', prompt: 'Brazilian Portuguese (pt-BR), not European Portuguese' },
  { code: 'es', name: 'Spanish', prompt: 'Spanish (neutral Latin American Spanish, unless the prospect is in Spain)' },
  { code: 'ar', name: 'Arabic', prompt: 'Modern Standard Arabic' },
  { code: 'de', name: 'German', prompt: 'German (formal, using Sie)' },
  { code: 'ko', name: 'Korean', prompt: 'Korean (polite and formal)' },
  { code: 'zh', name: 'Chinese (Simplified)', prompt: 'Simplified Chinese (Mandarin)' },
  { code: 'he', name: 'Hebrew', prompt: 'Hebrew' },
].map(l => ({ ...l, custom: false }));

/** The built-in languages, then the ones an admin added. */
export async function languages(): Promise<Language[]> {
  let extra: { id: number; name: string; prompt: string | null }[] = [];
  try { extra = await service('GET', '/items/languages?fields=id,name,prompt&sort=name&limit=-1'); } catch { /* collection not created yet */ }
  return [...BUILT_IN, ...extra.map(e => ({ id: e.id, code: `c${e.id}`, name: e.name, prompt: e.prompt || e.name, custom: true }))];
}

const squash = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
export const MAX_CUSTOM = 40;

/** Throws a message for the admin if the language can't be added. */
export async function checkNewLanguage(name: string, prompt: string) {
  if (!/^[\p{L}\p{N} ()\-.,']{2,40}$/u.test(name)) throw new Error('Enter the language’s name, for example Swahili or Chinese (Traditional). Letters only, up to 40.');
  if (prompt.length > 120 || /[<>{}\n\r]/.test(prompt)) throw new Error('The instruction must be one short line (up to 120 characters), without < > or { }.');
  const all = await languages();
  if (all.some(l => squash(l.name) === squash(name))) throw new Error(`${all.find(l => squash(l.name) === squash(name))!.name} is already in the list.`);
  if (all.filter(l => l.custom).length >= MAX_CUSTOM) throw new Error(`You can add up to ${MAX_CUSTOM} languages. Remove one first.`);
}
