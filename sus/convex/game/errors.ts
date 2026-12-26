import { ConvexError } from "convex/values";

/** Every message is Portuguese and goes straight to the screen. */
export function fail(message: string): never {
  throw new ConvexError(message);
}
