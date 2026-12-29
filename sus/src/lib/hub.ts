/** The site that sends groups of friends here. Only the room code ever comes from an address. */
export const HUB_URL = (process.env.NEXT_PUBLIC_HUB_URL || "https://jogos.srv2148555.hstgr.cloud").replace(/\/+$/, "");

/** The code of a hub room, or null for anything else. */
export function readHubCode(value: unknown): string | null {
  return typeof value === "string" && /^[a-z]{4}$/i.test(value) ? value.toUpperCase() : null;
}

export const hubRoomUrl = (hub: string) => `${HUB_URL}/${hub}`;
