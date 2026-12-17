'use server';
import { revalidatePath } from 'next/cache';
import { assertAccess, currentUser } from '@/lib/directus';
import { MailError, checkReplies, connectMailbox, disconnectMailbox, saveLogo, saveSignature, sendTest, sendToContact } from '@/lib/mail';

type Result = { error?: string; ok?: string };
async function attempt(work: () => Promise<string>): Promise<Result> {
  try { return { ok: await work() }; } catch (e) {
    if (e instanceof MailError) return { error: e.message };
    console.error(e);
    return { error: 'Something went wrong. Try again.' };
  }
}

export async function connectMail(address: string, password: string, signature: string) {
  const user = await currentUser();
  const r = await attempt(async () => {
    address = String(address).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || !password) throw new MailError('Enter your email address and its password.');
    await connectMailbox(user.id, address, String(password), String(signature).slice(0, 2000));
    return 'Connected.';
  });
  revalidatePath('/email');
  return r;
}
export async function disconnectMail() {
  const user = await currentUser();
  const r = await attempt(async () => { await disconnectMailbox(user.id); return 'Disconnected.'; });
  revalidatePath('/email');
  return r;
}
export async function updateSignature(signature: string) {
  const user = await currentUser();
  return attempt(async () => { await saveSignature(user.id, String(signature).slice(0, 2000)); return 'Signature saved.'; });
}
export async function testMail() {
  const user = await currentUser();
  return attempt(async () => `Sent. Look in the inbox of ${await sendTest(user.id)}.`);
}
export async function checkNow() {
  await currentUser();
  const r = await attempt(async () => { await checkReplies(); return 'Checked. New replies appear in Tasks and on the prospect.'; });
  revalidatePath('/', 'layout');
  return r;
}
export async function sendEmail(institution: number, contactId: number, subject: string, body: string, cc: string, bcc: string, draftId: number | null) {
  await assertAccess(institution);
  if (!Number.isSafeInteger(contactId)) return { error: 'Choose who to send it to.' };
  const user = await currentUser();
  const r = await attempt(async () => `Sent to ${await sendToContact(user, institution, contactId, String(subject), String(body), String(cc ?? ''), String(bcc ?? ''), Number.isSafeInteger(draftId) ? draftId : null)}`);
  revalidatePath('/', 'layout');
  return r;
}

export async function updateLogo(logo: string | null) {
  const user = await currentUser();
  const r = await attempt(async () => { await saveLogo(user.id, logo === null ? null : String(logo)); return logo ? 'Logo saved.' : 'Logo removed.'; });
  revalidatePath('/email');
  return r;
}
