import type { PropsWithChildren, Ref } from "react";

import { ScrollView, StyleSheet, View } from "react-native";

import { colors, spacing } from "../../theme";

type ScreenProps = PropsWithChildren<{
  scroll?: boolean;
  scrollRef?: Ref<ScrollView>;
}>;

export function Screen({ children, scroll = true, scrollRef }: ScreenProps) {
  if (!scroll) {
    return <View style={styles.screen}>{children}</View>;
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },

  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,

    // Future mini-player will occupy
    // the area immediately above tabs.
    paddingBottom: 120,
  },
});
