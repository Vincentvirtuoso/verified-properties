// Notification kinds and their wording. Change text here, not in the database.
// Keep the wording free of personal, buyer or property details. Email must work without them.

export const NOTIFICATION_KINDS = [
  "firm.listed",
  "firm.suspended",
  "firm.paused",
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export type NotificationData = {
  firm_id?: string;
};

// Which app a notification opens. Each app resolves this to its own address.
export type NotificationLink = {
  app: "marketing" | "client" | "admin";
  path: string;
};

export type NotificationCopy = {
  title: string;
  body: string;
  link: NotificationLink | null;
  emailSubject: string;
  emailText: string;
};

const EMAIL_CLOSING =
  "Sign in to Verified Properties to see the details. For your privacy, this email does not include any information about your account or firm.";

export const NOTIFICATION_COPY: Record<NotificationKind, NotificationCopy> = {
  "firm.listed": {
    title: "Your firm is now listed",
    body: "Your firm is visible in the consultant directory.",
    link: { app: "marketing", path: "/firm" },
    emailSubject: "Your firm is now listed",
    emailText: `Your firm is now visible in the Verified Properties consultant directory.\n\n${EMAIL_CLOSING}`,
  },
  "firm.suspended": {
    title: "Your firm has been suspended",
    body: "Your firm is not visible in the directory. Contact Verified Properties for details.",
    link: { app: "marketing", path: "/firm" },
    emailSubject: "Action: your firm has been suspended",
    emailText: `Your firm has been suspended and is not visible in the consultant directory.\n\n${EMAIL_CLOSING}`,
  },
  "firm.paused": {
    title: "Action needed: accept the updated terms",
    body: "Your firm has been taken off the directory until a staff member accepts the current terms.",
    link: { app: "marketing", path: "/firm" },
    emailSubject: "Action needed: accept the updated terms",
    emailText: `Your firm has been taken off the consultant directory until a staff member accepts the current Verified Properties terms.\n\n${EMAIL_CLOSING}`,
  },
};

const FALLBACK: NotificationCopy = {
  title: "New notification",
  body: "Sign in to see the details.",
  link: null,
  emailSubject: "You have a new notification",
  emailText: EMAIL_CLOSING,
};

export function isKnownKind(kind: string): kind is NotificationKind {
  return (NOTIFICATION_KINDS as readonly string[]).includes(kind);
}

export function describeNotification(kind: string): NotificationCopy {
  return isKnownKind(kind) ? NOTIFICATION_COPY[kind] : FALLBACK;
}
