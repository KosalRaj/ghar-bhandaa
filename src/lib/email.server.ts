/**
 * @file Account Emails.
 * @description Sends sign-up and password emails through Resend.
 */

export type AccountEmail = 'confirm' | 'reset' | 'existing'

// Never put names or other text typed at sign-up in these emails: anyone can register someone
// else's address, and could use that to send them a message.
const EMAILS: Record<
  AccountEmail,
  { subject: string; intro: string; button: string; outro: string }
> = {
  confirm: {
    subject: 'Confirm your email for Ghar Bhandaa',
    intro: 'Confirm this email address to finish setting up your account.',
    button: 'Confirm Email',
    outro:
      'The link works for 24 hours. If you did not sign up, ignore this email.',
  },
  reset: {
    subject: 'Choose a new Ghar Bhandaa password',
    intro: 'Someone asked to change the password for this email address.',
    button: 'Choose a New Password',
    outro:
      'The link works for 1 hour. If you did not ask for this, ignore this email.',
  },
  existing: {
    subject: 'You already have a Ghar Bhandaa account',
    intro:
      'Someone tried to sign up with this email address, but it already has an account. If you forgot the password, choose a new one.',
    button: 'Choose a New Password',
    outro: 'If this was not you, ignore this email.',
  },
}

const isLocal = (link: string) =>
  ['localhost', '127.0.0.1'].includes(new URL(link).hostname)

/**
 * Sends an account email.
 *
 * @remarks
 * Each address gets at most one email of each kind per minute; extra ones are skipped. Without a
 * `RESEND_API_KEY`, the link is printed to the terminal when running locally.
 *
 * @throws Error if the email could not be sent.
 */
export async function sendAccountEmail(
  env: CloudflareBindings,
  kind: AccountEmail,
  to: string,
  link: string,
): Promise<void> {
  const { subject, intro, button, outro } = EMAILS[kind]

  if (!env.RESEND_API_KEY) {
    if (!isLocal(link)) {
      throw new Error('RESEND_API_KEY is not set, so no email was sent')
    }
    console.log(`\n[email to ${to}] ${subject}\n${link}\n`)
    return
  }

  const { success } = await env.EMAIL_LIMITER.limit({ key: `${kind}:${to}` })
  if (!success) return

  const href = link.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [to],
      subject,
      text: `${intro}\n\n${button}: ${link}\n\n${outro}`,
      html: `<div style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#18181b;max-width:480px">
<p>${intro}</p>
<p><a href="${href}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#18181b;color:#ffffff;text-decoration:none">${button}</a></p>
<p style="color:#71717a;font-size:13px">${outro}</p>
</div>`,
    }),
  })
  if (!response.ok) {
    throw new Error(
      `Resend refused the email (${response.status}): ${await response.text()}`,
    )
  }
}
