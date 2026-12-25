import { useEffect, useState } from "react";
import { Pressable, Text, View, StyleSheet, AppState } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { usePlayback } from "../../context/PlaybackContext";
import { useAuth } from "../../context/AuthContext";
import { usePremium } from "../../context/PremiumContext";
import { listSongs, localSong, readPass, removeSong, type Download } from "../../storage/offlineMusic";
import { offlineAllowed, type OfflinePass } from "../../utils/premiumAccess";
import { colors } from "../../theme";

export function Downloads() {
  const auth = useAuth();
  const premium = usePremium();
  const focused = useIsFocused();
  const [pass, setPass] = useState<OfflinePass | null>(null);
  const [now, setNow] = useState(Date.now);
  const id = auth.status === "authenticated" ? auth.user?.id : auth.offlineOwner;
  useEffect(() => {
    setPass(null);
    if (!id || !focused || (premium.status && !premium.active)) return;
    let live = true;
    void readPass().then(value => { if (live) setPass(value); }).catch(() => {});
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { live = false; clearInterval(timer); };
  }, [id, focused, premium.status, premium.active]);
  if (!id || !focused) return null;
  const allowed = premium.active || (!premium.status && offlineAllowed(pass,id,now));
  return <SavedSongs key={id} owner={id} allowed={allowed} />;
}

function SavedSongs({owner, allowed}: {owner:number; allowed:boolean}) {
  const [songs, setSongs] = useState<Download[]>([]);
  const [error,setError] = useState("");
  const [selected,setSelected] = useState<number | null>(null);
  const playback = usePlayback();
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const blocked = !allowed || !!playback.activeAd || playback.partyMode;
  useEffect(() => {
    void listSongs(owner).then(setSongs).catch(() => setError("Cannot open downloads."));
  }, [owner]);
  useEffect(() => {
    if (blocked || playback.isPlaying) player.pause();
  }, [blocked, playback.isPlaying, player]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => {
      if (state !== "active") player.pause();
    });
    return () => sub.remove();
  }, [player]);
  async function play(id:number) {
    if (blocked) return;
    if (selected === id && status.playing) { player.pause(); return; }
    try {
      setError("");
      playback.pause();
      if (selected !== id || status.didJustFinish || status.currentTime >= status.duration) {
        player.replace({uri:localSong(owner,id)});
        setSelected(id);
      }
      player.play();
    } catch { setError("Could not play this download."); }
  }
  return <View style={{marginVertical:16,gap:8}}>
    <Text style={styles.title}>Downloads · {songs.length}</Text>
    <Text style={styles.copy}>{allowed ? "Use a song’s menu to download it. Connect daily to confirm Premium." : "Connect to verify Premium before playing downloads."}</Text>
    {!!error && <Text accessibilityRole="alert" style={styles.copy}>{error}</Text>}
    {songs.map(song => <View key={song.id} style={styles.row}>
      <Pressable disabled={blocked} accessibilityRole="button" style={{flex:1,padding:12}} onPress={() => void play(song.id)}>
        <Text style={styles.title}>{selected === song.id && status.playing ? "Ⅱ" : "▶"} {song.song_title}</Text>
        <Text style={styles.copy}>{song.artist_name}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={{padding:14}} onPress={async () => {
        try {
          if (selected === song.id) { player.pause(); setSelected(null); }
          await removeSong(owner,song.id);
          setSongs(old => old.filter(item => item.id !== song.id));
        } catch { setError("Could not remove download."); }
      }}><Text style={{color:colors.accentTurquoise}}>Remove</Text></Pressable>
    </View>)}
  </View>;
}
const styles = StyleSheet.create({
  title:{color:colors.textPrimary,fontWeight:"700",fontSize:16},
  copy:{color:colors.textSecondary,lineHeight:20},
  row:{flexDirection:"row",alignItems:"center",backgroundColor:colors.cardGraphite,borderRadius:12},
});
