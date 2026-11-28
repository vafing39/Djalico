import { View } from "react-native";

type Props = {
  /** Height in px. Defaults to 16. */
  size?: number;
};

/** Empty space placed at the end of a screen's scroll content, so the last
 * item doesn't sit flush against the tab bar. Use this instead of an inline
 * `<View style={{ height: … }} />` so the bottom spacing stays consistent. */
export default function BottomSpacer({ size = 16 }: Props) {
  return <View style={{ height: size }} />;
}
