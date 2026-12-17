import { currentUser } from '@/lib/directus';
import { mailboxOf } from '@/lib/mail';
import { MailSettings } from '@/components/mail';

export default async function MyEmail() {
  const user = await currentUser();
  const m = await mailboxOf(user.id);
  return <MailSettings address={m?.address ?? null} problem={m?.last_error ?? null} logo={m?.logo ?? null}
    signature={m?.signature ?? `${user.first_name || 'Your name'}\nTopBrainer · topbrainer.com\n\nIf you'd rather not hear from us, just reply "unsubscribe".`} />;
}
