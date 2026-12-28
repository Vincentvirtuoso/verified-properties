import { NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClientFromServer } from "@affilhomes/shared/supabase/server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ enquiryId: string }> },
) {
  try {
    const { enquiryId } = await params;

    // Authenticate using the user's session.
    const supabase = await createClientFromServer();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!url || !secretKey) {
      console.error("Missing Supabase server environment variables.");
      return NextResponse.json(
        { error: "Server configuration error" },
        { status: 500 },
      );
    }

    // Privileged client: all access checks below are mandatory.
    const db = createSupabaseClient(url, secretKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data: inquiry, error: inquiryError } = await db
      .from("inquiries")
      .select("id, viewer_id, listing_id, assigned_cs_agent")
      .eq("id", enquiryId)
      .maybeSingle();

    if (inquiryError) throw inquiryError;

    if (!inquiry) {
      return NextResponse.json({ error: "Enquiry not found" }, { status: 404 });
    }

    // Buyers cannot access the full transcript.
    if (inquiry.viewer_id === user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data: property, error: propertyError } = await db
      .from("properties")
      .select("id, owner_id, owner_type, company_id")
      .eq("id", inquiry.listing_id)
      .maybeSingle();

    if (propertyError) throw propertyError;

    if (!property) {
      return NextResponse.json({ error: "Listing not found" }, { status: 404 });
    }

    let allowed = false;

    if (property.company_id) {
      const { data: company, error: companyError } = await db
        .from("companies")
        .select("id, owner_id")
        .eq("id", property.company_id)
        .maybeSingle();

      if (companyError) throw companyError;

      if (company?.owner_id === user.id) {
        allowed = true;
      } else {
        const { data: membership, error: membershipError } = await db
          .from("company_members")
          .select("role, permissions")
          .eq("company_id", property.company_id)
          .eq("user_id", user.id)
          .maybeSingle();

        if (membershipError) throw membershipError;

        allowed =
          membership?.role === "admin" ||
          (Array.isArray(membership?.permissions) &&
            membership.permissions.includes("manage_ai_calling"));
      }
    } else {
      allowed =
        property.owner_id === user.id || inquiry.assigned_cs_agent === user.id;
    }

    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data: call, error: callError } = await db
      .from("enquiry_calls")
      .select("id")
      .eq("inquiry_id", enquiryId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (callError) throw callError;

    if (!call) {
      return NextResponse.json({ error: "Call not found" }, { status: 404 });
    }

    const { data: transcript, error: transcriptError } = await db
      .from("enquiry_call_transcripts")
      .select("transcript, created_at")
      .eq("call_id", call.id)
      .maybeSingle();

    if (transcriptError) throw transcriptError;

    return NextResponse.json(
      {
        callId: call.id,
        transcript: transcript?.transcript ?? [],
        createdAt: transcript?.created_at ?? null,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      },
    );
  } catch (error) {
    console.error("Failed to fetch enquiry call transcript:", error);

    return NextResponse.json(
      { error: "Unable to fetch transcript" },
      { status: 500 },
    );
  }
}
