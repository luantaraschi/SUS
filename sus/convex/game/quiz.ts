/**
 * Questions people ask each other, one at a time. Pure, and shared with the
 * screens, which read the answers out on the same clock.
 */

/** Reading the answers out: the first paper, the gap between papers, and time to compare them. */
export const READING = { firstAt: 1400, every: 600, rest: 3000, restEach: 350 } as const;

export const readingMs = (people: number) =>
  READING.firstAt + people * (READING.every + READING.restEach) + READING.rest;

/** What people type rarely ends in a question mark. */
export const asQuestion = (text: string, limit: number) =>
  !text || /[?!.\u2026]$/.test(text) || Array.from(text).length >= limit ? text : `${text}?`;
