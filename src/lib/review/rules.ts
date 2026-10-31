// When the rating prompt may appear (src/lib/review/ask-for-review.ts).
// No React Native imports here (tested in Node).

const MIN_DAYS_USING = 3;
const DAYS_BETWEEN_ASKS = 120;
const MAX_ASKS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Not in the first days, at most 3 times ever, 120 days apart. */
export function mayAsk(
  now: number,
  firstSeen: number,
  previous: number[],
): boolean {
  if (now - firstSeen < MIN_DAYS_USING * DAY_MS) return false;
  if (previous.length >= MAX_ASKS) return false;
  const last = Math.max(0, ...previous);
  return now - last >= DAYS_BETWEEN_ASKS * DAY_MS;
}
