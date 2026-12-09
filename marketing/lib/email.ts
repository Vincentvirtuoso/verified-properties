import { Resend } from "resend";
import type { EmailMessage } from "@affilhomes/shared/notifications/dispatch";

const apiKey = process.env.RESEND_API_KEY;
const from = process.env.NOTIFICATIONS_FROM;

if (!apiKey || !from) {
}

const resend = apiKey ? new Resend(apiKey) : null;

export async function sendNotificationEmail(
  message: EmailMessage,
): Promise<void> {
  if (!resend || !from) {
    throw new Error(
      "Email is not configured: set RESEND_API_KEY and NOTIFICATIONS_FROM",
    );
  }

  const { error } = await resend.emails.send({
    from,
    to: message.to,
    subject: message.subject,
    text: message.text,
  });

  if (error) {
    throw new Error(`Resend rejected the email: ${error.message}`);
  }
}
