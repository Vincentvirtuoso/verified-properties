import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { dispatchPendingEmails } from "@affilhomes/shared/notifications/dispatch";
import { sendNotificationEmail } from "@/lib/email";

export async function GET(req: NextRequest) {
  const expected = `Bearer ${process.env.CRON_SECRET}`;
  if (
    !process.env.CRON_SECRET ||
    req.headers.get("authorization") !== expected
  ) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const service = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  const result = await dispatchPendingEmails(service, sendNotificationEmail);
  return NextResponse.json(result);
}

export const dynamic = "force-dynamic";
