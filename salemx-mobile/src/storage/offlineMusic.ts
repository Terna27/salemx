import * as FS from "expo-file-system/legacy";
import * as SecureStore from "expo-secure-store";
import { offlineAllowed, type OfflinePass } from "../utils/premiumAccess";
import type { MusicTrack } from "../types/music";

const key = "salemx.offline.pass.v1";
let writes = Promise.resolve();
export function savePass(pass: OfflinePass | null) {
  writes = writes.catch(() => {}).then(() => pass
    ? SecureStore.setItemAsync(key, JSON.stringify(pass))
    : SecureStore.deleteItemAsync(key));
  return writes;
}
export async function readPass() {
  await writes;
  const raw = await SecureStore.getItemAsync(key);
  const pass: OfflinePass | null = raw ? JSON.parse(raw) : null;
  return pass && offlineAllowed(pass, pass.owner, Date.now()) ? pass : null;
}

export type Download = Pick<MusicTrack, "id" | "song_title" | "artist_name">;
function folder(owner: number) {
  if (!FS.documentDirectory || !Number.isSafeInteger(owner) || owner <= 0) throw Error("Device storage unavailable.");
  return FS.documentDirectory + "premium-" + owner + "/";
}
export function localSong(owner: number, id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) throw Error("Invalid track.");
  return folder(owner) + id + ".mp3";
}
export async function listSongs(owner: number) {
  const path = folder(owner);
  if (!(await FS.getInfoAsync(path)).exists) return [];
  const songs: Download[] = [];
  for (const name of await FS.readDirectoryAsync(path)) {
    if (!/^\d+\.json$/.test(name)) continue;
    try {
      const song: Download = JSON.parse(await FS.readAsStringAsync(path + name));
      if (name === song.id + ".json" && (await FS.getInfoAsync(localSong(owner, song.id))).exists) songs.push(song);
    } catch { /* Ignore interrupted entries. */ }
  }
  return songs;
}
const working = new Set<string>();
export async function removeSong(owner: number, id: number) {
  const file = localSong(owner,id);
  if (working.has(file)) throw Error("Download in progress.");
  await FS.deleteAsync(file, {idempotent:true});
  await FS.deleteAsync(folder(owner) + id + ".json", {idempotent:true});
}
export async function downloadSong(owner: number, track: MusicTrack) {
  const file = localSong(owner, track.id);
  if (working.has(file)) throw Error("Already downloading.");
  if (!/^https:\/\//i.test(track.audio_url)) throw Error("This song is unavailable for download.");
  working.add(file);
  const tmp = file + ".part";
  try {
    const path = folder(owner);
    await FS.makeDirectoryAsync(path, {intermediates:true});
    if ((await FS.getInfoAsync(file)).exists) return;
    const result = await FS.downloadAsync(track.audio_url, tmp);
    const info = await FS.getInfoAsync(tmp);
    if (result.status !== 200 || !info.exists || !info.size ||
        (result.mimeType && !/^(audio\/|application\/octet-stream)/i.test(result.mimeType))) {
      throw Error("Download failed. Try again.");
    }
    if ((await readPass())?.owner !== owner) throw Error("Reconnect to verify Premium.");
    const {id, song_title, artist_name} = track;
    await FS.writeAsStringAsync(path + id + ".json", JSON.stringify({id, song_title, artist_name}));
    await FS.moveAsync({from:tmp, to:file});
  } finally {
    working.delete(file);
    await FS.deleteAsync(tmp,{idempotent:true}).catch(() => {});
  }
}
