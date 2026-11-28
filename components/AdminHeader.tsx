import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { color } from "@/config/adminTheme";
import { useLanguage } from "@/hooks/useLanguage";

type Props = {
  title: string;
  count: number;
  countLabel: string;
  onAdd: () => void;
  addLabel?: string;
  searchValue?: string;
  onSearchChange?: (text: string) => void;
  searchPlaceholder?: string;
};

export default function AdminHeader({
  title,
  count,
  countLabel,
  onAdd,
  addLabel,
  searchValue,
  onSearchChange,
  searchPlaceholder,
}: Props) {
  const { t } = useLanguage();
  const { width, height } = useWindowDimensions();
  // Landscape: title, count and add button share one compact row; search stays below.
  const isLandscape = width > height;
  const hasSearch = searchValue !== undefined && onSearchChange !== undefined;
  const resolvedAddLabel = addLabel ?? t("common.add");
  const resolvedSearchPlaceholder = searchPlaceholder ?? `${t("common.search")}…`;

  return (
    <LinearGradient
      colors={[color.navyDeep, color.navy]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.header, isLandscape && styles.headerLandscape]}
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.eyebrow}>{t("admin.settings.eyebrow")}</Text>
          <Text style={styles.title}>{title}</Text>
        </View>
        <View style={[styles.headerRight, isLandscape && styles.headerRightLandscape]}>
          <View style={[styles.countBadge, isLandscape && styles.countBadgeLandscape]}>
            <Text style={[styles.countText, isLandscape && styles.countTextLandscape]}>{count}</Text>
            <Text style={[styles.countLabel, isLandscape && styles.countLabelLandscape]}>{countLabel}</Text>
          </View>
          <Pressable style={styles.addBtn} onPress={onAdd}>
            <Ionicons name="add" size={22} color={color.navy} />
            <Text style={styles.addBtnText}>{resolvedAddLabel}</Text>
          </Pressable>
        </View>
      </View>

      {hasSearch && (
        <View style={styles.searchContainer}>
          <Ionicons
            name="search"
            size={16}
            color="rgba(255,255,255,0.5)"
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
          <TextInput
            placeholder={resolvedSearchPlaceholder}
            placeholderTextColor="rgba(255,255,255,0.4)"
            style={styles.searchInput}
            value={searchValue}
            onChangeText={onSearchChange}
            returnKeyType="search"
          />
          {searchValue.length > 0 && (
            <Pressable
              onPress={() => onSearchChange("")}
              hitSlop={13}
              accessibilityRole="button"
              accessibilityLabel={t("common.clearSearch")}
            >
              <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.5)" />
            </Pressable>
          )}
        </View>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    gap: 14,
  },
  headerLandscape: {
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  eyebrow: {
    fontSize: 12,
    color: "rgba(255,255,255,0.5)",
    fontWeight: "500",
    marginBottom: 2,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: color.white,
    letterSpacing: -0.4,
  },
  headerRight: { alignItems: "flex-end", gap: 10 },
  headerRightLandscape: { flexDirection: "row", alignItems: "center" },
  countBadge: {
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: "center",
  },
  countBadgeLandscape: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    paddingHorizontal: 14,
  },
  countText: { fontSize: 24, fontWeight: "800", color: color.white },
  countTextLandscape: { fontSize: 18 },
  countLabel: { fontSize: 11, color: "rgba(255,255,255,0.5)", marginTop: 1 },
  countLabelLandscape: { fontSize: 12, marginTop: 0 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: color.yellow,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  addBtnText: { fontSize: 13, fontWeight: "700", color: color.navy },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    height: "100%",
    paddingVertical: 0,
    fontSize: 14,
    color: color.white,
  },
});
