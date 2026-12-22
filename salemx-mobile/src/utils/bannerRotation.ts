import type { AdDeliveryItem } from "../types/ads";

export const BANNER_TIME_MS = 12_000;

// Shuffle without replacement. Interleave campaigns so a large upload
// cannot occupy consecutive slots while other campaigns await a turn.
type Banner = Pick<AdDeliveryItem, "campaign_id" | "creative_id" | "placement" | "media_type" | "media_url">;
export function bannerRound<T extends Banner>(items: T[], previous?: T) {
  const unique = new Map<number, T>();
  for (const item of items) {
    if (item.placement === "music_feed_banner" && item.media_type === "image" &&
        item.media_url?.trim()) unique.set(item.creative_id, item);
  }
  const pool = [...unique.values()];
  const result: T[] = [];
  let last = previous;
  const served = new Set<number>();
  while (pool.length) {
    let choices = pool.filter(a => !served.has(a.campaign_id));
    if (!choices.length) {
      served.clear();
      choices = pool;
    }
    const others = choices.filter(a => a.campaign_id !== last?.campaign_id);
    if (others.length) choices = others;
    else if (choices.length > 1) choices = choices.filter(a => a.creative_id !== last?.creative_id);
    const next: T = choices[Math.floor(Math.random() * choices.length)];
    result.push(next);
    served.add(next.campaign_id);
    pool.splice(pool.indexOf(next), 1);
    last = next;
  }
  return result;
}

export function visibleDelta(previous: number, now: number) {
  const gap = now - previous;
  return previous && gap > 0 && gap <= 500 ? gap : 0;
}
