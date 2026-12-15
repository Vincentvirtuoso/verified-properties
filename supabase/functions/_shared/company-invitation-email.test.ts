import { sendCompanyInvitationEmail } from "./company-invitation-email.ts";

Deno.test("invitation email includes a safe, tokenized link and escaped names", async () => {
  let sentUrl = "";
  let sentInit: RequestInit | undefined;
  const result = await sendCompanyInvitationEmail(
    {
      apiKey: "test-key",
      from: "Affilhomes <invites@example.test>",
      to: "invitee@example.test",
      companyName: "A <Company>",
      inviterName: "Owner & Admin",
      role: "member",
      appOrigin: "https://app.example.test",
      token: "a+b/c",
    },
    async (input, init) => {
      sentUrl = String(input);
      sentInit = init;
      return new Response(null, { status: 202 });
    },
  );

  if (!result.ok || result.status !== 202) {
    throw new Error("Expected a successful mocked Resend response");
  }
  if (sentUrl !== "https://api.resend.com/emails") {
    throw new Error("Expected the Resend endpoint");
  }

  const body = JSON.parse(String(sentInit?.body)) as {
    to: string[];
    html: string;
  };
  if (body.to[0] !== "invitee@example.test") {
    throw new Error("Expected the invitation recipient");
  }
  if (!body.html.includes("A &lt;Company&gt;")) {
    throw new Error("Expected company name HTML escaping");
  }
  if (!body.html.includes("Owner &amp; Admin")) {
    throw new Error("Expected inviter name HTML escaping");
  }
  if (!body.html.includes("token=a%2Bb%2Fc")) {
    throw new Error("Expected URL-encoded invitation token");
  }
  if (
    (sentInit?.headers as Record<string, string>).Authorization !==
    "Bearer test-key"
  ) {
    throw new Error("Expected the configured API key to be used for auth");
  }
});

Deno.test("invitation email reports Resend HTTP failures", async () => {
  const result = await sendCompanyInvitationEmail(
    {
      apiKey: "test-key",
      from: "Affilhomes <invites@example.test>",
      to: "invitee@example.test",
      companyName: "Test Co",
      inviterName: "Owner",
      role: "admin",
      appOrigin: "https://app.example.test",
      token: "token",
    },
    async () => new Response(null, { status: 422 }),
  );

  if (result.ok || result.status !== 422) {
    throw new Error("Expected the mocked Resend rejection to be preserved");
  }
});

Deno.test("invitation email reports network failures without throwing", async () => {
  const result = await sendCompanyInvitationEmail(
    {
      apiKey: "test-key",
      from: "Affilhomes <invites@example.test>",
      to: "invitee@example.test",
      companyName: "Test Co",
      inviterName: "Owner",
      role: "member",
      appOrigin: "https://app.example.test",
      token: "token",
    },
    async () => {
      throw new Error("network unavailable");
    },
  );

  if (result.ok || result.status !== 0) {
    throw new Error("Expected a network failure result");
  }
});
