export type EmailNotificationResult = 'sent' | 'not_configured' | 'failed';

export function isEmailNotificationConfigured(): boolean {
  return Boolean(process.env['RESEND_API_KEY'] && process.env['EMAIL_FROM']);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

export async function sendNotificationEmail(input: {
  recipient: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}): Promise<EmailNotificationResult> {
  const apiKey = process.env['RESEND_API_KEY'];
  const from = process.env['EMAIL_FROM'];
  if (!apiKey || !from || !input.recipient) return 'not_configured';

  const subject = input.subject.replace(/[\r\n]+/g, ' ').slice(0, 180);
  const safeText = escapeHtml(input.text).replaceAll('\n', '<br>');

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': input.idempotencyKey,
      },
      body: JSON.stringify({
        from,
        to: [input.recipient],
        subject,
        text: input.text,
        html: `<div style="font-family:Arial,sans-serif;line-height:1.5">${safeText}</div>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      console.error(`Reminder email delivery failed with Resend status ${response.status}.`);
      return 'failed';
    }
    return 'sent';
  } catch (error) {
    console.error('Reminder email delivery request failed:', error);
    return 'failed';
  }
}
