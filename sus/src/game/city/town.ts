import { useScreen } from "../phases/table/seats";
import { HOUSE_RATIO } from "./House";

const BAR = 76;
const GAP = 8;
const MAX_HOUSE = 210;

/** As many houses per row as leaves each one as big as the space allows. */
export function layTown(count: number, width: number, height: number) {
  let best = { rows: 1, seat: 0 };
  for (let rows = 1; rows <= Math.min(5, count); rows++) {
    const seat = Math.min(width / Math.ceil(count / rows), (height / rows - GAP) * HOUSE_RATIO, MAX_HOUSE);
    if (seat > best.seat + 1) best = { rows, seat };
  }
  return { rows: best.rows, seat: Math.floor(best.seat) };
}

/** Lying down, the strip with the words stands beside the town instead of under it. */
export function useTown(count: number) {
  const { width, height } = useScreen();
  const isShort = height <= 480;
  const strip = height < 620 ? 118 : 140;
  const room = isShort ? width * 0.62 - 24 : Math.min(width - 16, 1180);
  return { ...layTown(count, room, height - BAR - (isShort ? 10 : strip) - 14), isShort };
}
