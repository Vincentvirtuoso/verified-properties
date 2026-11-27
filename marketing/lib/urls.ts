const raw = process.env.NEXT_PUBLIC_CLIENT_URL;
if (!raw) throw new Error("NEXT_PUBLIC_CLIENT_URL is not set");

export const CLIENT_URL = raw.replace(/\/$/, "");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function consultantRequestUrl(propertyId: string): string {
  if (!UUID.test(propertyId)) throw new Error("Invalid property id");
  return `${CLIENT_URL}/properties/${propertyId}/consultant`;
}

export function consultantListUrl(): string {
  return `${CLIENT_URL}/consultants`;
}

export function clientPropertiesUrl(): string {
  return `${CLIENT_URL}/properties`;
}