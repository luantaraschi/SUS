import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createRelay } from "../relay";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A server that answers only when told to. */
function slowServer() {
  const got: string[] = [];
  const answers: (() => void)[] = [];
  const send = (text: string) => {
    got.push(text);
    return new Promise<void>((resolve) => answers.push(resolve));
  };
  return { got, send, answer: async () => (answers.shift()?.(), await vi.advanceTimersByTimeAsync(0)) };
}

test("one request at a time, and only the newest goes next", async () => {
  const server = slowServer();
  const relay = createRelay(server.send, 250);
  relay.push(() => "a");
  relay.push(() => "ab");
  relay.push(() => "abc");
  await vi.advanceTimersByTimeAsync(5000);
  expect(server.got).toEqual(["a"]);
  await server.answer();
  expect(server.got).toEqual(["a", "abc"]);
});

test("keeps the pace while the pen moves, and skips what did not change", async () => {
  const got: string[] = [];
  const relay = createRelay(async (text) => got.push(text), 250);
  for (let ms = 0; ms < 1000; ms += 10) {
    relay.push(() => String(Math.floor(ms / 500)));
    await vi.advanceTimersByTimeAsync(10);
  }
  expect(got).toEqual(["0", "1"]);
});

test("lifting the pen does not wait for the pace", async () => {
  const got: string[] = [];
  const relay = createRelay(async (text) => got.push(text), 250);
  relay.push(() => "a");
  await vi.advanceTimersByTimeAsync(20);
  relay.push(() => "ab");
  relay.settle(() => "abc");
  await vi.advanceTimersByTimeAsync(0);
  expect(got).toEqual(["a", "abc"]);
});

test("survives a refusal, and is silent once closed", async () => {
  const got: string[] = [];
  const relay = createRelay(async (text) => {
    got.push(text);
    if (got.length === 1) throw new Error("no");
  }, 100);
  relay.push(() => "a");
  await vi.advanceTimersByTimeAsync(200);
  relay.push(() => "b");
  await vi.advanceTimersByTimeAsync(200);
  relay.push(() => "c");
  relay.push(() => "d");
  relay.close();
  await vi.advanceTimersByTimeAsync(500);
  expect(got).toEqual(["a", "b", "c"]);
});
