import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import type { PropsWithChildren } from "react";

type Props = PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  edges?: readonly Edge[];
}>;

/** Plain SafeAreaView wrapper, used as the top-level container across the
 * app instead of importing SafeAreaView directly in every screen. Defaults
 * to the common top/right/left case; pass `edges` to override (e.g. modals
 * and full-screen forms need all four, screens with a custom header that
 * bleeds under the status bar use ["left","right","bottom"]). */
export default function SafeScreen({
  children,
  style,
  edges = ["top", "right", "left"],
}: Props) {
  return (
    <SafeAreaView style={[styles.container, style]} edges={edges}>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
