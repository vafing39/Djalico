import { DEFAULT_GRADIENT } from "@/config/categoryGradients";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";

type Props = {
  /** "small" for thumbnails (~72px), "large" for cards and heroes. */
  size?: "small" | "large";
  style?: StyleProp<ViewStyle>;
};

/** Default cover shown when a video / course / parcours has no image:
 * brand blue gradient with a musical note in the middle. */
export default function CoverFallback({ size = "large", style }: Props) {
  return (
    <LinearGradient
      colors={DEFAULT_GRADIENT}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.container, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Ionicons
        name="musical-notes"
        size={size === "small" ? 26 : 48}
        color="rgba(255,255,255,0.85)"
      />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
});
