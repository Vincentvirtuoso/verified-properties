import type { NotificationLink } from "./catalogue";

export type AppUrls = {
  marketing: string;
  client: string;
  admin: string;
};

export function notificationHref(
  link: NotificationLink | null,
  urls: AppUrls,
): string | null {
  if (!link) return null;
  return `${urls[link.app].replace(/\/$/, "")}${link.path}`;
}
