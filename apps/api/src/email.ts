/** Sends one email through Resend. Throws if it could not be handed over. */
export async function sendEmail(to: string, subject: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL ?? 'noreply@resend.dev';
  if (!apiKey) {
    console.error(`Email "${subject}" not sent: RESEND_API_KEY is missing`);
    throw new Error('Email is not set up');
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from, to, subject, html }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    console.error(`Email "${subject}" refused by Resend (${res.status}): ${await res.text()}`);
    throw new Error('Email could not be sent');
  }
}
