'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { MailError, removeAppMail, saveAppMail, sendAppTest } from '@/lib/mail';

type Result = { error?: string; ok?: string };
async function attempt(work: (admin: { id: string; email: string }) => Promise<string>): Promise<Result> {
  const admin = await requireAdmin();
  try {
    const ok = await work(admin as { id: string; email: string });
    revalidatePath('/team/email');
    return { ok };
  } catch (e) {
    if (e instanceof MailError) return { error: e.message.charAt(0).toUpperCase() + e.message.slice(1) };
    console.error(e);
    return { error: 'Something went wrong. Try again.' };
  }
}

export async function saveSender(address: string, fromName: string, host: string, port: number, password: string) {
  return attempt(async () => { await saveAppMail({ address: String(address), fromName: String(fromName), host: String(host), port: Number(port), password: String(password) }); return 'Saved. The mail server accepted it.'; });
}
export async function removeSender() {
  return attempt(async () => { await removeAppMail(); return 'Removed.'; });
}
export async function testSender(to: string) {
  return attempt(async admin => {
    to = String(to).trim();
    if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(to)) throw new MailError('Enter the address to send the test to.');
    return `Sent to ${to}, from ${await sendAppTest(admin.id, to)}.`;
  });
}
