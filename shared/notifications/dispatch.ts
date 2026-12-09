import type { SupabaseClient } from "@supabase/supabase-js";
import { isKnownKind, NOTIFICATION_COPY } from "./catalogue";

export type EmailMessage = { to: string; subject: string; text: string };
export type EmailSender = (message: EmailMessage) => Promise<void>;

const MAX_ATTEMPTS = 3;

// Sends every pending notification email. Run on a schedule from one app only.
// service must be a service-role client created on the server.
export async function dispatchPendingEmails(
  service: SupabaseClient,
  send: EmailSender,
  batchSize = 50,
): Promise<{ sent: number; failed: number }> {
  const { data: pending, error } = await service
    .from("notifications")
    .select("id, kind, recipient_id, email_attempts")
    .eq("email_status", "pending")
    .lt("email_attempts", MAX_ATTEMPTS)
    .order("created_at", { ascending: true })
    .limit(batchSize);

  if (error) throw error;

  let sent = 0;
  let failed = 0;

  for (const row of pending ?? []) {
    if (!isKnownKind(row.kind)) {
      await service
        .from("notifications")
        .update({ email_status: "failed" })
        .eq("id", row.id);
      failed++;
      continue;
    }

    const { data: userData, error: userError } =
      await service.auth.admin.getUserById(row.recipient_id);
    const to = userData?.user?.email;

    if (userError || !to) {
      await service
        .from("notifications")
        .update({ email_status: "failed" })
        .eq("id", row.id);
      failed++;
      continue;
    }

    const copy = NOTIFICATION_COPY[row.kind];

    try {
      await send({ to, subject: copy.emailSubject, text: copy.emailText });
      await service
        .from("notifications")
        .update({ email_status: "sent" })
        .eq("id", row.id);
      sent++;
    } catch {
      const attempts = row.email_attempts + 1;
      await service
        .from("notifications")
        .update({
          email_attempts: attempts,
          email_status: attempts >= MAX_ATTEMPTS ? "failed" : "pending",
        })
        .eq("id", row.id);
      failed++;
    }
  }

  return { sent, failed };
}
