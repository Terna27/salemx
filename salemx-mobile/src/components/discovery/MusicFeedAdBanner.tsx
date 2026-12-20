import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  Image,
  Pressable,
  StyleSheet,
  Linking,
  AppState,
  type ScrollView,
} from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import type { AdDeliveryItem } from "../../types/ads";
import { recordAdEvent } from "../../api/ads";

type Props = {
  ad: AdDeliveryItem;
  viewport: React.RefObject<ScrollView | null>;
};

export const MusicFeedAdBanner: React.FC<Props> = ({ ad, viewport }) => {
  const focused = useIsFocused();
  const image = useRef<View>(null);
  const [aspectRatio, setAspectRatio] = React.useState(3);
  const [loaded, setLoaded] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [sessionId] = React.useState(
    () => `banner_${Date.now()}_${Math.random().toString(36).slice(2)}`,
  );
  const recorded = useRef(false);

  useEffect(() => {
    if (!focused || !loaded || failed || recorded.current) return;
    let start = 0;
    let last = 0;
    let generation = 0;
    let pending = false;
    const reset = () => {
      generation++;
      pending = false;
      start = 0;
    };
    const subscription = AppState.addEventListener("change", reset);
    const sample = () => {
      const feed = viewport.current?.getNativeScrollRef();
      const target = image.current;
      if (!feed || !target || AppState.currentState !== "active") {
        reset();
        return;
      }
      if (pending || recorded.current) return;
      pending = true;
      const current = generation;
      feed.measureInWindow((left, top, width, height) => {
        if (current !== generation) return;
        target.measureInWindow((x, y, w, h) => {
          if (current !== generation) return;
          pending = false;
          const dx = Math.max(0, Math.min(left + width, x + w) - Math.max(left, x));
          const dy = Math.max(0, Math.min(top + height, y + h) - Math.max(top, y));
          const percent = w > 0 && h > 0 ? 100 * dx * dy / (w * h) : 0;
          const now = Date.now();
          if (now - last > 500) start = 0;
          last = now;
          if (!(percent >= 50)) {
            start = 0;
            return;
          }
          if (!start) start = now;
          if (now - start < 1000) return;
          recorded.current = true;
          clearInterval(timer);
          void recordAdEvent({
            campaign_id: ad.campaign_id,
            creative_id: ad.creative_id,
            placement: "music_feed_banner",
            placement_id: ad.placement_id,
            event_type: "impression",
            idempotency_key: `imp_${ad.ad_id}_${sessionId}`,
            session_id: sessionId,
            visibility_percentage: Math.min(100, Math.floor(percent)),
            duration_ms: now - start,
          });
        });
      });
    };
    const timer = setInterval(sample, 200);
    sample();
    return () => {
      reset();
      clearInterval(timer);
      subscription.remove();
    };
  }, [ad, focused, loaded, failed, sessionId, viewport]);

  if (failed || ad.media_type !== "image" || !ad.media_url) return null;
  const clickable = /^https?:\/\/[^\s]+$/i.test(ad.destination_url?.trim() || "");
  const handlePress = () => {
    if (!ad.destination_url) return;
    const dest = ad.destination_url.trim();
    if (!/^https?:\/\//i.test(dest)) return;

    void recordAdEvent({
      campaign_id: ad.campaign_id,
      creative_id: ad.creative_id,
      placement: "music_feed_banner",
      placement_id: ad.placement_id,
      event_type: "click",
      idempotency_key: `click_${ad.ad_id}_${sessionId}_${Date.now()}`,
      session_id: sessionId,
      metadata: { destination_url: dest },
    });

    void Linking.openURL(dest).catch(() => undefined);
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.sponsoredBadge}>
          <Text style={styles.sponsoredText}>Sponsored</Text>
        </View>
        <Text numberOfLines={1} style={styles.advertiserName}>
          {ad.advertiser_name}
        </Text>
      </View>

      <Pressable
        disabled={!clickable || !loaded}
        accessibilityRole={clickable ? "link" : "image"}
        accessibilityLabel={`Advertisement for ${ad.name}`}
        onPress={handlePress}
        style={({ pressed }) => [
          styles.bannerPressable,
          pressed && { opacity: 0.88 },
        ]}
      >
        <View ref={image} collapsable={false}>
          <Image
            onLoad={({ nativeEvent: { source } }) => {
              if (source?.width > 0 && source.height > 0) {
                setAspectRatio(source.width / source.height);
              }
              setLoaded(true);
            }}
            onError={() => setFailed(true)}
            source={{ uri: ad.media_url }}
            style={[styles.bannerImage, { aspectRatio }]}
            resizeMode="contain"
          />
        </View>
        <View style={styles.bottomBar}>
          <View style={styles.metaColumn}>
            <Text numberOfLines={1} style={styles.adTitle}>
              {ad.name}
            </Text>
          </View>
          {clickable && <View style={styles.ctaButton}>
            <Text style={styles.ctaText}>{ad.cta_label || "Learn more"}</Text>
            <Ionicons
              name="arrow-forward"
              size={13}
              color="#FFFFFF"
              style={{ marginLeft: 4 }}
            />
          </View>}
        </View>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: "96%",
    marginVertical: 14,
    borderRadius: 14,
    backgroundColor: "#1B1B22",
    overflow: "hidden",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#15151B",
  },
  sponsoredBadge: {
    backgroundColor: "rgba(255, 94, 58, 0.18)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginRight: 8,
  },
  sponsoredText: {
    color: "#FF5E3A",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  advertiserName: {
    color: "rgba(255, 255, 255, 0.8)",
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },
  bannerPressable: {
    width: "100%",
  },
  bannerImage: {
    width: "100%",
    backgroundColor: "#24242E",
  },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#1B1B22",
  },
  metaColumn: {
    flex: 1,
    marginRight: 12,
  },
  adTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  ctaButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FF5E3A",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  ctaText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
