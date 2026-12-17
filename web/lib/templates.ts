import 'server-only';
import { service } from '@/lib/directus';
import type { Kind } from '@/lib/assistant';

export type Template = { id: number; name: string; kind: Kind; mode: 'exact' | 'inspired'; body: string; owner: string | null; shared: boolean };
const FIELDS = 'id,name,kind,mode,body,owner,shared';

/** What this person may use: their own templates and the team's. Agents have no direct read access, so every read goes through here. */
export async function visibleTemplates(userId: string, admin = false) {
  const all = await service<Template[]>('GET', `/items/templates?fields=${FIELDS}&filter[archived][_neq]=true&sort=name&limit=-1`);
  return admin ? all : all.filter(t => t.shared || t.owner === userId);
}

export async function usableTemplate(userId: string, id: number, kind: Kind) {
  return (await visibleTemplates(userId)).find(t => t.id === id && t.kind === kind) ?? null;
}

type Default = { id: number; user_id: string; kind: Kind; template: number };
export const defaultRows = () => service<Default[]>('GET', '/items/template_defaults?fields=id,user_id,kind,template&limit=-1');

/** The template preselected for each kind: the person's own choice first, then the team's. */
export function pickDefaults(rows: Default[], usable: Template[], userId: string) {
  const out: Partial<Record<Kind, number>> = {};
  for (const who of ['team', userId])
    for (const r of rows) if (r.user_id === who && usable.some(t => t.id === r.template && t.kind === r.kind)) out[r.kind] = r.template;
  return out;
}

export async function setDefaultRow(who: string, kind: Kind, template: number | null) {
  const old = (await defaultRows()).filter(r => r.user_id === who && r.kind === kind).map(r => r.id);
  if (old.length) await service('DELETE', '/items/template_defaults', old);
  if (template) await service('POST', '/items/template_defaults', { user_id: who, kind, template });
}
