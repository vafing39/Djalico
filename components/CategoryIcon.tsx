import type React from "react";
import { categoryKey, getCategoryColor } from "@/config/categoryGradients";
import { BookOpen, Drum, Guitar, Music, Piano } from "lucide-react-native";
import Svg, { Circle, Path } from "react-native-svg";

type IconProps = { size: number; color: string; strokeWidth: number };

// Custom icons for instruments Lucide doesn't ship, drawn in the same
// 24×24 outline style (round caps/joins, no fill) so they sit alongside it.
function Saxophone({ size, color, strokeWidth }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {/* mouthpiece + neck */}
      <Path d="M5 2l3 1.5L11 6" />
      {/* body going down then curving up into the bell */}
      <Path d="M11 6v9a4 4 0 0 0 8 0v-2" />
      {/* bell */}
      <Path d="M16.5 13h5" />
      {/* keys */}
      <Circle cx={11} cy={9} r={0.6} />
      <Circle cx={11} cy={12} r={0.6} />
    </Svg>
  );
}

function Trumpet({ size, color, strokeWidth }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {/* mouthpiece + lead pipe */}
      <Path d="M2 11h2M4 10v2" />
      <Path d="M4 11h11" />
      {/* bell flare */}
      <Path d="M15 11l6-4v10l-6-4" />
      {/* valve loop */}
      <Path d="M6 11v3a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2v-1" />
      {/* valves */}
      <Path d="M8 8v3M10.5 8v3M13 8v3" />
    </Svg>
  );
}

type IconComponent = React.ComponentType<IconProps>;

const ICONS: Record<string, IconComponent> = {
  guitare: Guitar,
  basse: Guitar,
  piano: Piano,
  balafon: Drum,
  percussions: Drum,
  theorie: BookOpen,
  saxophone: Saxophone,
  trompette: Trumpet,
  tout: Music,
};

type Props = {
  /** Category title (e.g. "Guitare", "Théorie"); unknown titles get a music note. */
  title?: string | null;
  size?: number;
  /** Defaults to the category's own accent color. */
  color?: string;
  strokeWidth?: number;
};

/** SVG icon for a category, chosen (with its color) from its title. */
export default function CategoryIcon({ title, size = 22, color, strokeWidth = 2 }: Props) {
  const Icon = ICONS[categoryKey(title)] ?? Music;
  return <Icon size={size} color={color ?? getCategoryColor(title)} strokeWidth={strokeWidth} />;
}
