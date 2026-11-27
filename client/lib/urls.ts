const raw = process.env.NEXT_PUBLIC_MARKETING_SITE_URL;
if (!raw) throw new Error("NEXT_PUBLIC_MARKETING_SITE_URL is not set");

export const MARKETING_URL = raw.replace(/\/$/, "");

export function marketingConsultantsUrl(): string {
  return `${MARKETING_URL}/legal-consultants`;
}
