/**
 * Resolve a stored media URL (`media-source://`, media path, data URL, http URL)
 * into something an <img> can load. Returns undefined while resolving or when empty.
 */

import { useEffect, useState } from "react";
import type { Connection } from "home-assistant-js-websocket";
import { resolveMediaUrl } from "../lib/skyDarkApi";
import { haMediaImgSrc } from "../lib/haMediaImgUrl";

export function useResolvedMediaUrl(
  rawUrl: string | undefined | null,
  conn: Connection | null,
): string | undefined {
  const [resolved, setResolved] = useState<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    const raw = (rawUrl ?? "").trim();
    if (!raw) {
      setResolved(undefined);
      return;
    }
    if (
      raw.startsWith("data:") ||
      raw.startsWith("blob:") ||
      raw.startsWith("http://") ||
      raw.startsWith("https://") ||
      raw.startsWith("/media/") ||
      raw.startsWith("/local/")
    ) {
      setResolved(haMediaImgSrc(raw));
      return;
    }
    if (!conn) {
      setResolved(undefined);
      return;
    }
    resolveMediaUrl(conn, raw)
      .then((url) => {
        if (!cancelled) setResolved(url ? haMediaImgSrc(url) : undefined);
      })
      .catch(() => {
        if (!cancelled) setResolved(undefined);
      });
    return () => {
      cancelled = true;
    };
  }, [rawUrl, conn]);

  return resolved;
}
