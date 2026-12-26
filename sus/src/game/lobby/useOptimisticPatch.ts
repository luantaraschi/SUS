"use client";

import { useCallback, useRef, useState } from "react";

const keysOf = <T extends object>(value: T) => Object.keys(value) as (keyof T)[];

/**
 * A server object the host edits in place. The change shows at once and stays
 * on top of the server value until that very change has landed, so an older
 * value never flashes through. Edits made while a request is out are merged
 * into the next one: ten taps on "plus" cost two requests, not ten.
 *
 * `send` resolves to false when the server refused; the control then goes back
 * to what the server says. `null` means there is no server to talk to.
 */
export function useOptimisticPatch<T extends object>(
  server: T,
  send: ((patch: Partial<T>) => Promise<boolean>) | null,
) {
  const [overlay, setOverlay] = useState<Partial<T>>({});
  const waiting = useRef<Partial<T>>({});
  const flight = useRef<Promise<void> | null>(null);

  const change = useCallback(
    (patch: Partial<T>) => {
      setOverlay((current) => ({ ...current, ...patch }));
      if (!send) return;
      waiting.current = { ...waiting.current, ...patch };
      if (flight.current) return;

      const run = async () => {
        while (keysOf(waiting.current).length > 0) {
          const sent = waiting.current;
          waiting.current = {};
          await send(sent);
          // Convex resolves a mutation after its result reached the queries.
          const newer = waiting.current;
          setOverlay((current) => {
            const next = { ...current };
            for (const key of keysOf(sent)) if (!(key in newer)) delete next[key];
            return next;
          });
        }
        flight.current = null;
      };
      flight.current = run();
    },
    [send],
  );

  /** Resolves once everything the host touched is saved. */
  const settled = useCallback(async () => {
    await flight.current;
  }, []);

  return { value: { ...server, ...overlay } as T, change, settled };
}
