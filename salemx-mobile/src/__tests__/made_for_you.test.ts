import test from "node:test";
import assert from "node:assert/strict";
import { madeForYou, recentSkips, recordMusicSkip } from "../utils/madeForYou.ts";
import type { MusicTrack } from "../types/music";
import type { ListeningHistoryItem } from "../types/playback";

const song = (id:number, artist_id = id, genre = "Soul") =>
  ({id, artist_id, genre, audio_url:"track.mp3"} as MusicTrack);
const played = (music: MusicTrack, qualified_play_count: number) =>
  ({music, qualified_play_count} as ListeningHistoryItem);

test("frequent artists lead, then likes and compatible new songs", () => {
  const candidates = [song(3,3," soul "), song(4,2), song(5,1), song(6,6,"Rock")];
  assert.deepEqual(madeForYou(candidates,[played(song(1),5)],[song(2)],[],[]).map(t=>t.id),[5,4,3]);
});
test("no invented preferences for a new account or an unqualified play", () => {
  assert.deepEqual(madeForYou([song(2)],[played(song(1),0)],[],[],[]),[]);
  assert.deepEqual(madeForYou([song(2)],[],[],[],[]),[]);
});
test("exclude recent, liked, hidden, trending, duplicate and unavailable songs", () => {
  const tracks = [song(1),song(2),song(3),song(4),song(5),song(5),{...song(6),audio_url:""}];
  assert.deepEqual(madeForYou(tracks,[played(song(1),1)],[song(2)],[3],[song(4)]),[song(5)]);
});
test("limit to two per artist and twelve total", () => {
  const tracks = Array.from({length:60},(_,i)=>song(i+1,Math.floor(i/4)));
  const picks = madeForYou(tracks,[],[song(100)],[],[]);
  assert.equal(picks.length,12);
  assert.equal(new Set(picks.map(t=>t.artist_id)).size,6);
});
test("manual skip list is bounded and isolated by listener", () => {
  for(let i=1;i<=32;i++) recordMusicSkip(1,i);
  assert.equal(recentSkips(1)?.length,30);
  assert.equal(recentSkips(2),undefined);
  assert.equal(recentSkips(undefined),undefined);
  assert.deepEqual(madeForYou([song(32)],[],[song(90)],recentSkips(1)!,[]),[]);
});
