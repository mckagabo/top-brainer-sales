export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { checkReplies } = await import('@/lib/mail');
    const g = globalThis as any;
    g.__replyTimer ??= setInterval(() => checkReplies().catch(e => console.error('reply check', e.message)), Number(process.env.MAIL_POLL_MS || 120_000));
  }
}
