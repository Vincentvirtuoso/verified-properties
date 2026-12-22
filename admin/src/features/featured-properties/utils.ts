const END_DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Africa/Lagos",
});

export function formatEndDate(iso: string): string {
  return END_DATE.format(new Date(iso));
}
