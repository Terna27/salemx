import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("audio artwork is scoped to the current break and has no skip action", () => {
  const banner = readFileSync("src/components/playback/AudioAdBanner.tsx", "utf8");
  const provider = readFileSync("src/context/PlaybackContext.tsx", "utf8");
  assert.match(provider, /activeAd && activeAdBreak && \(\s*<AudioAdBanner key=\{activeAdBreak.breakID\}/);
  assert.match(banner, /width: width \* 0\.84, height: height \* 0\.72/);
  assert.match(banner, /onRequestClose=\{minimize\}/);
  assert.match(banner, /onError=\{minimize\}/);
  assert.doesNotMatch(banner, /skip|playNext|seekTo/i);
});
