import React, { useState } from "react";
import { Image, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { formatRemainingAdTime, type ActiveAdDisplayState } from "../../utils/musicAudioAds";

export function AudioAdBanner({ state, playing, toggle }: {
  state: ActiveAdDisplayState;
  playing: boolean;
  toggle: () => void;
}) {
  const [hidden, setHidden] = useState(false);
  const [ready, setReady] = useState(false);
  const { width, height } = useWindowDimensions();
  const { ad } = state;
  const uri = ad.companion_url;
  if (hidden || !uri || !/^https:\/\//i.test(uri)) return null;
  const minimize = () => setHidden(true);
  const compact = height < 500;
  if (!ready) return (
    <Image source={{uri}} accessible={false} style={{position:"absolute", width:1, height:1, opacity:0}}
      onLoad={() => setReady(true)} onError={minimize} />
  );
  return (
    <Modal transparent animationType="fade" visible={ready} onRequestClose={minimize}
      supportedOrientations={["portrait", "landscape"]}>
      <View style={styles.shade}>
        <View style={[styles.card, {width: width * 0.84, height: height * 0.72}]}>
          <Pressable accessibilityRole="link" accessibilityLabel={ad.name + ". Learn more"}
            style={StyleSheet.absoluteFill} onPress={state.openSponsor}>
            <Image source={{uri}} resizeMode="contain" style={StyleSheet.absoluteFill}
              onError={minimize} />
          </Pressable>
        </View>
        <View style={[styles.row, {width: width * 0.84, position:"absolute", top:compact ? 0 : "4%"}]}>
          <Text numberOfLines={1} style={[styles.text, {flex:1}]}>
            Sponsored · {state.isLoading ? "Loading" : formatRemainingAdTime(state.remainingSeconds)}
          </Text>
          <Pressable accessibilityRole="button" onPress={minimize} style={styles.action}>
            <Text style={styles.text}>Minimize</Text>
          </Pressable>
        </View>
        <View style={[styles.row, {width: width * 0.84, position:"absolute", bottom:compact ? 0 : "4%"}]}>
          <Pressable accessibilityRole="button" style={styles.action} onPress={toggle}>
            <Text style={styles.text}>{playing ? "Pause" : "Play"}</Text>
          </Pressable>
          <Pressable accessibilityRole="link" style={[styles.action, styles.cta]} onPress={state.openSponsor}>
            <Text style={styles.text}>Learn more</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: {flex:1, alignItems:"center", justifyContent:"center", backgroundColor:"rgba(6,7,12,0.94)"},
  card: {backgroundColor:"#11131a", borderRadius:16, overflow:"hidden"},
  row: {flexDirection:"row", justifyContent:"space-between", alignItems:"center"},
  text: {color:"white", fontWeight:"600", fontSize:14},
  action: {paddingHorizontal:14, minHeight:44, justifyContent:"center", borderRadius:22},
  cta: {backgroundColor:"#c03922"},
});
