export type Spot = { left: number; top: number; width: number; height: number; origin: string };
type Box = Pick<DOMRect, "left" | "right" | "top" | "bottom" | "width" | "height">;

const GAP = 14;
const EDGE = 8;

/**
 * Where the peeked card opens: above the thumb, or below when there is no room
 * up there. A phone lying down has neither, so there it opens beside the
 * button. Wherever it is, it is all on the screen.
 */
export function spotFor(box: Box, screen: { width: number; height: number }): Spot {
  const width = Math.min(340, screen.width - 24);
  const height = Math.round(width * 0.62);
  const clamp = (value: number, most: number, edge: number) => Math.max(edge, Math.min(value, most - edge));
  const centre = box.left + box.width / 2;
  const left = clamp(centre - width / 2, screen.width - width, 12);
  const above = box.top - height - GAP;
  const below = box.bottom + GAP;
  if (above > EDGE) return { left, top: above, width, height, origin: `${centre - left}px 110%` };
  if (below + height <= screen.height - EDGE) return { left, top: below, width, height, origin: `${centre - left}px -10%` };
  const middle = box.top + box.height / 2;
  const top = clamp(middle - height / 2, screen.height - height, EDGE);
  const isLeft = box.left >= screen.width - box.right;
  const beside = isLeft ? box.left - width - GAP : box.right + GAP;
  return { left: clamp(beside, screen.width - width, EDGE), top, width, height, origin: `${isLeft ? "104%" : "-4%"} ${middle - top}px` };
}
