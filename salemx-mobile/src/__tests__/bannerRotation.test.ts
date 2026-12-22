import test from "node:test";
import assert from "node:assert/strict";
import { bannerRound, visibleDelta, BANNER_TIME_MS } from "../utils/bannerRotation.ts";

const image = (creative_id: number, campaign_id = 5) => ({
  creative_id, campaign_id, media_type: "image", placement: "music_feed_banner",
  media_url: "https://example.org/banner.jpg",
});
test("two banners in one campaign alternate across rounds", () => {
  const pair = [image(1), image(2)];
  assert.deepEqual(bannerRound(pair, pair[1]), pair);
  assert.deepEqual(bannerRound(pair, pair[0]), [...pair].reverse());
});
test("each campaign gets a turn before a second creative", () => {
  const items = [image(1), image(2), image(3,6), image(4,7)];
  const round = bannerRound(items);
  assert.equal(new Set(round.slice(0,3).map(a => a.campaign_id)).size, 3);
  assert.deepEqual(round.map(a => a.creative_id).sort(), [1,2,3,4]);
});
test("empty, single, duplicate and unusable ads", () => {
  assert.deepEqual(bannerRound([]), []);
  assert.deepEqual(bannerRound([image(1), image(1), {...image(2),media_url:" "},
    {...image(3),media_type:"video"}, {...image(4),placement:"other"}]), [image(1)]);
});
test("paused time and long sampling gaps do not advance rotation", () => {
  assert.equal(visibleDelta(0, 8000), 0);
  assert.equal(visibleDelta(1000, 9000), 0);
  assert.equal(visibleDelta(1000, 1200) * 60, BANNER_TIME_MS);
});
