import type { MusicTrack } from "../types/music";
import type { ListeningHistoryItem } from "../types/playback";

const normalize = (s: string) => s?.trim().toLowerCase() || "";
const artist = (t: MusicTrack) => t.artist_id != null ? String(t.artist_id) : normalize(t.artist_name);

export function madeForYou(
  candidates: MusicTrack[], history: ListeningHistoryItem[], likes: MusicTrack[],
  hidden: number[], trending: MusicTrack[],
) {
  const blocked = new Set(hidden);
  const seen = new Set([...hidden, ...trending.map(t => t.id)]);
  const artists = new Map<string, number>();
  const genres = new Map<string, number>();
  function learn(t: MusicTrack, weight: number) {
    seen.add(t.id);
    if (blocked.has(t.id) || !weight) return;
    const a = artist(t);
    const g = normalize(t.genre);
    if (a) artists.set(a, (artists.get(a) ?? 0) + weight);
    if (g) genres.set(g, (genres.get(g) ?? 0) + weight);
  }
  history.forEach(h => learn(h.music, Math.min(5, Math.max(0, h.qualified_play_count || 0))));
  likes.forEach(t => learn(t, 3));
  if (!artists.size && !genres.size) return [];
  const ranked = candidates.flatMap(track => {
    if (seen.has(track.id) || !track.audio_url?.trim()) return [];
    seen.add(track.id);
    const key = artist(track) || "unknown:" + track.id;
    const score = 3 * (artists.get(key) ?? 0) + (genres.get(normalize(track.genre)) ?? 0);
    return score ? [{track, key, score}] : [];
  }).sort((a,b) => b.score - a.score);
  const counts = new Map<string, number>();
  const picks: MusicTrack[] = [];
  for (const {track,key} of ranked) {
    const count = counts.get(key) ?? 0;
    if (count >= 2) continue;
    counts.set(key, count + 1);
    picks.push(track);
    if (picks.length === 12) break;
  }
  return picks;
}

// Keep manual skips in memory only, isolated by listener.
const skips = new Map<number, number[]>();
const listeners = new Set<() => void>();
export function recordMusicSkip(owner: number, id: number) {
  skips.set(owner, [id, ...(skips.get(owner) ?? []).filter(i => i !== id)].slice(0, 30));
  listeners.forEach(fn => fn());
}
export function subscribeSkips(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function recentSkips(owner: number | undefined) {
  return owner ? skips.get(owner) : undefined;
}
