// How the Workout screen's cards follow a finger (#239)

// A drag from this close to either edge is the system's: iOS's swipe-back, or Android's back gesture
export const CARD_EDGE = 24;
// Past this far sideways, and more sideways than down, a drag is a swipe rather than a tap or a scroll
const SWIPE_START = 10;
const SIDEWAYS = 1.5;
// A swipe this far, as a share of the width, or this fast (px per ms), moves on a card
const MOVE_SHARE = 0.25;
const FLICK = 0.5;

// x0 is where the drag began on the screen, and screenWidth the screen's (the window's on the web)
export function isCardSwipe({ x0, dx, dy }: { x0: number; dx: number; dy: number }, screenWidth: number) {
  const clearOfEdges = x0 > CARD_EDGE && x0 < screenWidth - CARD_EDGE;
  return clearOfEdges && Math.abs(dx) > SWIPE_START && Math.abs(dx) > SIDEWAYS * Math.abs(dy);
}

// The card a swipe lands on: one on or back, or the same one
export function swipedTo(
  { index, count, dx, vx }: { index: number; count: number; dx: number; vx: number },
  width: number,
) {
  const step = dx < -width * MOVE_SHARE || vx < -FLICK ? 1 : dx > width * MOVE_SHARE || vx > FLICK ? -1 : 0;
  return Math.min(count - 1, Math.max(0, index + step));
}
