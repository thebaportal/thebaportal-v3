// One date rule for the app (Release 5, QA-15): the viewer's own local date, one
// format ("28 Nov 2026"), with the full local timestamp available as a tooltip.
// Server rendering has no viewer timezone, so <LocalDate> renders UTC on the server
// and switches to the viewer's local date once mounted (no hydration mismatch).
// Exports use the long form ("28 November 2026") of the same local date.

export const formatDay = (iso: string | Date, timeZone?: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", ...(timeZone ? { timeZone } : {}) });

export const formatLongDay = (iso: string | Date, timeZone?: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", ...(timeZone ? { timeZone } : {}) });

export const formatStamp = (iso: string | Date, timeZone?: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short", ...(timeZone ? { timeZone } : {}) });

/** A valid IANA zone name sent by the browser, or undefined. */
export function safeTimeZone(tz: unknown): string | undefined {
  if (typeof tz !== "string" || !tz || tz.length > 64) return undefined;
  try { new Intl.DateTimeFormat("en-GB", { timeZone: tz }); return tz; } catch { return undefined; }
}
