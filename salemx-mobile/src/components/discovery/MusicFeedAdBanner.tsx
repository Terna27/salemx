import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  Image,
  Pressable,
  StyleSheet,
  Linking,
  AppState,
  AccessibilityInfo,
  Animated,
  Easing,
  type ScrollView,
} from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import type { AdDeliveryItem } from "../../types/ads";
import { recordAdEvent } from "../../api/ads";

import { bannerRound, BANNER_TIME_MS, visibleDelta } from "../../utils/bannerRotation";

type Props = {
  ads: AdDeliveryItem[];
  viewport: React.RefObject<ScrollView | null>;
};

export const MusicFeedAdBanner: React.FC<Props> = ({ ads, viewport }) => {
  const [round, setRound] = React.useState(() => bannerRound(ads));
  const [selected, setSelected] = React.useState(round[0]);
  const index = Math.max(0, round.indexOf(selected));
  const seen = useRef(new Set<number>());
  const ad = round[index];
  const following = React.useMemo(
    () => index + 1 < round.length ? round : bannerRound(round, ad),
    [round, index, ad],
  );
  const nextIndex = index + 1 < round.length ? index + 1 : 0;
  const next = round.length > 1 ? following[nextIndex] : undefined;
  const [ready, setReady] = React.useState<AdDeliveryItem | null>(null);
  const [moving, setMoving] = React.useState(false);
  const [width, setWidth] = React.useState(0);
  const [heights, setHeights] = React.useState<Record<number, number>>({});
  const [reduceMotion, setReduceMotion] = React.useState(false);
  // Replace the offset on promotion so the incoming card stays at x=0.
  const progress = React.useMemo(() => new Animated.Value(0), [ad]);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (live) setReduceMotion(value);
    });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => { live = false; sub.remove(); };
  }, []);

  const advance = React.useCallback(() => setMoving(true), []);
  const skip = React.useCallback((failed: AdDeliveryItem) => {
    setMoving(false);
    setRound(items => items.filter(item => item !== failed));
  }, []);
  const measure = React.useCallback((id: number, height: number) => {
    setHeights(old => old[id] === height ? old : { ...old, [id]: height });
  }, []);

  useEffect(() => {
    if (!moving) return;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: reduceMotion ? 0 : 480,
      easing: Easing.inOut(Easing.cubic),
      // Interpolate the feed height alongside translation for mixed image ratios.
      useNativeDriver: false,
    });
    animation.start(({ finished }) => {
      if (!finished) return;
      setRound(following);
      setSelected(following[nextIndex]);
      setReady(null);
      setMoving(false);
    });
    return () => animation.stop();
  }, [moving, progress, reduceMotion, following, nextIndex]);

  if (!ad) return null;
  const from = heights[ad.creative_id];
  const to = next && heights[next.creative_id];
  const height = moving && from && to
    ? progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] })
    : undefined;
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, -width] });
  return (
    <Animated.View style={[styles.container, { height }]}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      pointerEvents={moving ? "none" : "auto"}>
      <Animated.View style={{ transform: [{ translateX }], flexShrink: 0 }}>
        {(next ? [ad, next] : [ad]).map(item => (
          <BannerSlide key={item.creative_id} ad={item} viewport={viewport}
            incoming={item !== ad} active={item === ad && !moving}
            onReady={setReady} measure={measure} seen={seen.current}
            advance={next && ready === next && width && from && to ? advance : undefined}
            skip={skip} />
        ))}
      </Animated.View>
    </Animated.View>
  );
};

type SlideProps = {
  incoming: boolean;
  active: boolean;
  onReady: (ad: AdDeliveryItem) => void;
  measure: (id: number, height: number) => void;
  seen: Set<number>;
  advance?: () => void;
  skip: (ad: AdDeliveryItem) => void;
  ad: AdDeliveryItem;
  viewport: React.RefObject<ScrollView | null>;
};

const BannerSlide: React.FC<SlideProps> = ({
  ad, viewport, seen, advance, skip, incoming, active, onReady, measure,
}) => {
  const focused = useIsFocused();
  const image = useRef<View>(null);
  const [aspectRatio, setAspectRatio] = React.useState(3);
  const [loaded, setLoaded] = React.useState(false);

  const elapsed = useRef(0);
  const [sessionId] = React.useState(
    () => `banner_${Date.now()}_${Math.random().toString(36).slice(2)}`,
  );
  useEffect(() => {
    if (loaded) return;
    const timeout = setTimeout(() => skip(ad), 15_000);
    return () => clearTimeout(timeout);
  }, [loaded, skip, ad]);

  useEffect(() => {
    if (incoming) elapsed.current = 0;
    if (loaded && incoming) onReady(ad);
  }, [loaded, incoming, onReady, ad]);

  useEffect(() => {
    if (!active || !focused || !loaded || (!advance && seen.has(ad.campaign_id))) return;
    let start = 0;
    let last = 0;

    let generation = 0;
    let pending = false;
    const reset = () => {
      generation++;
      last = 0;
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
      if (pending) return;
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
          if (!(percent >= 50)) {
            last = start = 0;
            return;
          }
          const delta = visibleDelta(last, now);
          if (!delta) start = now;
          last = now;
          elapsed.current += delta;
          if (advance && elapsed.current >= BANNER_TIME_MS) {
            clearInterval(timer);
            advance();
            return;
          }
          // All slides for a campaign share one viewable exposure per batch.
          if (seen.has(ad.campaign_id) || now - start < 1000) return;
          seen.add(ad.campaign_id);
          if (!advance) clearInterval(timer);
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
  }, [active, ad, focused, loaded, advance, seen, sessionId, viewport]);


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
    <View style={incoming ? styles.incoming : styles.slide}
      onLayout={event => measure(ad.creative_id, event.nativeEvent.layout.height)}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}>
      <View style={styles.headerRow}>
        <View style={styles.sponsoredBadge}>
          <Text style={styles.sponsoredText}>Sponsored</Text>
        </View>
        <Text numberOfLines={1} style={styles.advertiserName}>
          {ad.advertiser_name}
        </Text>
      </View>

      <Pressable
        disabled={!active || !clickable || !loaded}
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
            onError={() => skip(ad)}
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
  slide: { width: "100%" },
  incoming: { position: "absolute", top: 0, left: "100%", width: "100%" },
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
