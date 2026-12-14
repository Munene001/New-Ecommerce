import { Resend } from 'resend';
import type { WaitlistInput } from '@/lib/shelfWaitlist';

const resend = new Resend(process.env.RESEND_API_KEY);

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Tells PaziaTech that a shelf operator joined the waitlist. */
export async function sendShelfWaitlistEmail({ fullName, phone, location, vendorCount }: WaitlistInput) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://paziatech.co.ke';
  const rows: [string, string][] = [
    ['Name', fullName],
    ['WhatsApp', `+${phone}`],
    ['Location', location ?? '-'],
    ['Vendors', vendorCount != null ? String(vendorCount) : '-'],
  ];

  const html = `
    <div style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #f97316;">New shelf-operator prospect</h2>
      <table style="border-collapse: collapse;">
        ${rows
          .map(
            ([label, value]) =>
              `<tr><td style="padding: 6px 12px 6px 0; font-weight: bold;">${label}</td><td style="padding: 6px 0;">${escapeHtml(value)}</td></tr>`
          )
          .join('')}
      </table>
      <p><a href="https://wa.me/${phone}">Open WhatsApp chat</a> · <a href="${appUrl}/view/prospects">All prospects</a></p>
    </div>
  `;

  await resend.emails.send({
    from: 'PaziaTech <noreply@paziatech.co.ke>',
    to: 'hello@mail.paziatech.co.ke',
    subject: `Shelf waitlist: ${fullName}`,
    text: rows.map(([label, value]) => `${label}: ${value}`).join('\n'),
    html,
  });
}
