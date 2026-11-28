"use client";

import { useEffect, useState } from "react";
import { formatDay, formatStamp } from "@/lib/dates";

/** The viewer's local date ("28 Nov 2026") with the full local timestamp on hover. See src/lib/dates.ts. */
export default function LocalDate({ iso }: { iso: string }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!iso || isNaN(Date.parse(iso))) return null;
  return (
    <time dateTime={iso} title={mounted ? formatStamp(iso) : undefined}>
      {formatDay(iso, mounted ? undefined : "UTC")}
    </time>
  );
}
