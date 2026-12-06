export type InvitationRole = "admin" | "member";

export interface CompanyInvitationEmailInput {
  apiKey: string;
  from: string;
  to: string;
  companyName: string;
  inviterName: string;
  role: InvitationRole;
  appOrigin: string;
  token: string;
}

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character]!,
  );

export async function sendCompanyInvitationEmail(
  input: CompanyInvitationEmailInput,
  sendRequest: typeof fetch = fetch,
): Promise<{ ok: boolean; status: number }> {
  const companyName = escapeHtml(input.companyName);
  const inviterName = escapeHtml(input.inviterName);
  const subjectCompanyName =
    input.companyName.replace(/[\u0000-\u001f\u007f]+/g, " ").trim() ||
    "your company";
  const link = `${input.appOrigin}/invite?token=${encodeURIComponent(input.token)}`;
  const roleLabel = input.role === "admin" ? "an admin" : "a team member";

  try {
    const response = await sendRequest("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: input.from,
        to: [input.to],
        subject: `You're invited to join ${subjectCompanyName} on Affilhomes`,
        html: `
          <div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;color:#111">
            <h2 style="margin-bottom:8px">You're invited to join ${companyName}</h2>
            <p>${inviterName} invited you to join ${companyName} on Affilhomes as ${roleLabel}.</p>
            <p style="margin:24px 0">
              <a href="${link}" style="display:inline-block;background:#6d28d9;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">
                Accept invitation
              </a>
            </p>
            <p style="color:#555;font-size:13px">
              Sign in, or create an account, with this email address to accept.
              The link works once and expires in 7 days.
            </p>
          </div>`,
      }),
    });

    return { ok: response.ok, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
