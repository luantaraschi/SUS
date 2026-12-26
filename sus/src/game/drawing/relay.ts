/**
 * Sends the newest version of something that keeps changing: at most one
 * request at a time and one every `everyMs`. Whatever came up in between is
 * skipped, never queued. `make` only runs when there is a request to fill.
 */
export function createRelay(send: (text: string) => Promise<unknown>, everyMs: number) {
  let make: (() => string) | null = null;
  let sent: string | null = null;
  let isBusy = false;
  let isClosed = false;
  let openAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = async () => {
    clearTimeout(timer);
    timer = undefined;
    if (!make || isBusy || isClosed) return;
    const wait = openAt - Date.now();
    if (wait > 0) {
      timer = setTimeout(flush, wait);
      return;
    }
    const text = make();
    make = null;
    if (text === sent) return;
    sent = text;
    openAt = Date.now() + everyMs;
    isBusy = true;
    try {
      await send(text);
    } catch {
      // The next version goes anyway, and the hand-in carries the whole stroke.
      sent = null;
    }
    isBusy = false;
    void flush();
  };

  return {
    push(next: () => string) {
      make = next;
      if (timer === undefined) void flush();
    },
    /** The last word on it: does not wait for the next opening. */
    settle(next: () => string) {
      make = next;
      openAt = 0;
      void flush();
    },
    close() {
      isClosed = true;
      clearTimeout(timer);
    },
  };
}
