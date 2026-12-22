const LAGOS_OFFSET = "+01:00"; // Africa/Lagos: UTC+1, no DST

/** "2026-12-29T14:30" (from datetime-local, read as Lagos time) to ISO UTC. */
export function lagosLocalToIso(local: string): string {
  return new Date(`${local}:00${LAGOS_OFFSET}`).toISOString();
}

/** ISO UTC to "YYYY-MM-DDTHH:mm" in Lagos time, for datetime-local. */
export function isoToLagosLocal(iso: string): string {
  return new Date(Date.parse(iso) + 60 * 60 * 1000).toISOString().slice(0, 16);
}

export function nowLagosLocal(): string {
  return isoToLagosLocal(new Date().toISOString());
}
