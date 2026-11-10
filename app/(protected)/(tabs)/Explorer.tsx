import { formatDuration } from "@/utils/duration";
import { ThemeCard } from "@/components/ThemeCard";
import { VideoCard } from "@/components/VideoCard";
import VideoModal from "@/components/VideoModal";
import { color } from "@/config/color";
import { useCategories } from "@/hooks/useCategories";
import { useParcours } from "@/hooks/useParcours";
import { useVideos } from "@/hooks/useVideos";
import { useSaved } from "@/hooks/useSaved";
import { useLanguage } from "@/hooks/useLanguage";
import { useUserLevel } from "@/hooks/useUserLevel";
import { accessibleLevels, isLevelAccessible } from "@/utils/level";
import type { Category, Parcours, Video } from "@/types";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import SafeScreen from "@/components/SafeScreen";
// ─── Constants ────────────────────────────────────────────────────────────────

const TABS = ["Tout", "Vidéos", "Parcours"] as const;
type Tab = (typeof TABS)[number];
const TAB_KEYS: Record<Tab, string> = {
  Tout: "explorer.tabAll",
  Vidéos: "explorer.tabVideos",
  Parcours: "explorer.tabParcours",
};

const CATEGORY_GRADIENTS: Record<string, [string, string]> = {
  Guitare: ["#0E2B45", "#1A5F9A"],
  Piano: ["#2E4A1E", "#5A8A3C"],
  Saxophone: ["#1a3d5c", "#2A7FA5"],
  Trompette: ["#7B4F2E", "#C4813D"],
  Basse: ["#0D3348", "#1E6B8A"],
  Balafon: ["#5C2E00", "#A0522D"],
};
const DEFAULT_GRADIENT: [string, string] = ["#0E2B45", "#1A5F9A"];

// ─── Helpers ──────────────────────────────────────────────────────────────────

// ─── Adapters ─────────────────────────────────────────────────────────────────

function toCategoryTheme(
  cat: Category,
  videoCount: number,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  return {
    id: cat.id,
    title: cat.title,
    emoji: cat.emoji,
    count: t(
      videoCount === 1 ? "categorie.themes.videoCount" : "categorie.themes.videoCountPlural",
      { n: videoCount },
    ),
    colors: CATEGORY_GRADIENTS[cat.title] ?? DEFAULT_GRADIENT,
  };
}

function toParcoursItem(p: Parcours, t: (key: string) => string) {
  return {
    id: p.id,
    title: p.title,
    subtitle: formatDuration(p.total_duration_seconds),
    image: p.cover_image_url ?? "",
    tag: t(`common.level.${p.tag_type}`),
    tagType: p.tag_type,
    progress: 0,
    bookmarked: false,
    categorie: p.category?.title ?? "",
    url: "",
  };
}

function toVideoItem(v: Video, t: (key: string) => string) {
  const catTitle = v.category?.title ?? "";
  const mins = Math.floor(v.duration_seconds / 60);
  return {
    id: v.id,
    title: v.title,
    subtitle: v.subtitle ? `${v.subtitle} · ${mins} min` : `${catTitle} · ${mins} min`,
    image: v.image_url ?? "",
    tag: t(`common.level.${v.tag_type}`),
    tagType: v.tag_type,
    progress: 0,
    bookmarked: false,
    categorie: catTitle,
    categoryId: v.category?.id ?? "",
    url: v.url,
  };
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function ExploreScreen() {
  const { t } = useLanguage();
  const { categories } = useCategories();
  const { parcours } = useParcours();
  const { videos, videoProgress, saveProgress } = useVideos();
  const { isVideoSaved, toggleVideoSave } = useSaved();
  const userLevel = useUserLevel();

  const [activeTab, setActiveTab] = useState<Tab>("Tout");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedVideo, setSelectedVideo] = useState<{ id: string; url: string; title: string } | null>(null);
  const [filterVisible, setFilterVisible] = useState(false);
  const [filterLevel, setFilterLevel] = useState<"beginner" | "intermediate" | "expert" | null>(null);

  const publishedVideos = useMemo(() => videos.filter((v) => v.published), [videos]);
  const themes = useMemo(
    () => categories.map((cat) =>
      toCategoryTheme(cat, publishedVideos.filter((v) => v.category?.id === cat.id).length, t)
    ),
    [categories, publishedVideos, t],
  );
  const previewThemes = useMemo(() => themes.slice(0, 4), [themes]);
  const parcoursItems = useMemo(
    () => parcours.filter((p) => p.published).map((p) => toParcoursItem(p, t)),
    [parcours, t],
  );
  const videoItems = useMemo(
    () => publishedVideos.map((v) => ({ ...toVideoItem(v, t), bookmarked: isVideoSaved(v.id) })),
    [publishedVideos, isVideoSaved, t],
  );

  const q = searchQuery.toLowerCase().trim();

  const filteredThemes = useMemo(() => {
    const source = q ? themes : previewThemes;
    if (!q) return source;
    return themes.filter((t) => t.title.toLowerCase().includes(q));
  }, [themes, previewThemes, q]);

  const filteredParcours = useMemo(() => {
    let results = parcoursItems.filter((p) => isLevelAccessible(p.tagType, userLevel));
    if (q) results = results.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.categorie?.toLowerCase().includes(q)
    );
    if (filterLevel) results = results.filter((p) => p.tagType === filterLevel);
    return results;
  }, [parcoursItems, q, filterLevel, userLevel]);

  const filteredVideos = useMemo(() => {
    let results = videoItems.filter((v) => isLevelAccessible(v.tagType, userLevel));
    if (q) results = results.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.subtitle?.toLowerCase().includes(q) ||
        v.categorie?.toLowerCase().includes(q)
    );
    if (filterLevel) results = results.filter((v) => v.tagType === filterLevel);
    return results;
  }, [videoItems, q, filterLevel, userLevel]);

  const levelOptions = useMemo<{ labelKey: string; value: typeof filterLevel }[]>(
    () => [
      { labelKey: "explorer.levelAll", value: null },
      ...accessibleLevels(userLevel).map((lvl) => ({
        labelKey: `common.level.${lvl}`,
        value: lvl,
      })),
    ],
    [userLevel],
  );

  const handleProgress = useCallback(
    (currentTime: number, pct: number) => {
      if (!selectedVideo) return;
      saveProgress(selectedVideo.id, pct, currentTime);
    },
    [selectedVideo, saveProgress],
  );

  const hasNoResults =
    q.length > 0 &&
    filteredThemes.length === 0 &&
    filteredParcours.length === 0 &&
    filteredVideos.length === 0;

  // Which sections render for the active tab — a section only gets a top margin
  // when another one sits above it, so every tab starts at the same height.
  const showThemes = activeTab !== "Parcours" && filteredThemes.length > 0;
  const showParcours = activeTab !== "Vidéos" && filteredParcours.length > 0;
  const showVideos = activeTab !== "Parcours" && filteredVideos.length > 0;

  return (
    <SafeScreen style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <LinearGradient
        colors={[color.bgGradientTop, color.bgGradientBottom]}
        style={styles.gradient}
      >
        {/* ── Header ── */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerEyebrow}>{t("explorer.eyebrow")}</Text>
            <Text style={styles.headerTitle}>
              {t("explorer.title")} <Text style={styles.headerTitleAccent}>{t("explorer.titleAccent")}</Text>
            </Text>
          </View>
          <Pressable
            style={styles.filterBtn}
            onPress={() => setFilterVisible(true)}
            hitSlop={{ top: 2, bottom: 2, left: 2, right: 2 }}
            accessibilityRole="button"
            accessibilityLabel={t("explorer.filterLevel")}
          >
            <Feather name="sliders" size={18} color="#fff" />
            {filterLevel !== null && <View style={styles.filterBadge} />}
          </Pressable>
        </View>

        {/* ── Search ── */}
        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <Feather
              name="search"
              size={16}
              color={color.softGray}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
            <TextInput
              placeholder={t("explorer.searchPlaceholder")}
              placeholderTextColor={color.softGray}
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <Pressable
                onPress={() => setSearchQuery("")}
                hitSlop={14}
                accessibilityRole="button"
                accessibilityLabel={t("common.clearSearch")}
              >
                <Feather name="x" size={15} color={color.softGray} />
              </Pressable>
            )}
          </View>
        </View>

        {/* ── Tabs ── */}
        <View style={styles.tabsRow}>
          {TABS.map((tab) => (
            <Pressable
              key={tab}
              style={[styles.tab, activeTab === tab && styles.tabActive]}
              onPress={() => setActiveTab(tab)}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === tab }}
            >
              <Text
                style={[
                  styles.tabText,
                  activeTab === tab && styles.tabTextActive,
                ]}
              >
                {t(TAB_KEYS[tab])}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* ── Scrollable content ── */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {hasNoResults ? (
            <View style={styles.emptyState}>
              <Feather name="search" size={36} color={color.softGray} />
              <Text style={styles.emptyTitle}>{t("explorer.noResults")}</Text>
              <Text style={styles.emptySubtitle}>
                {t("explorer.noResultsDesc")}
              </Text>
            </View>
          ) : (
            <>
              {/* Thèmes — masqués en vue Parcours (les thèmes mènent vers des vidéos) */}
              {showThemes && (
                <>
                  <View
                    style={[styles.sectionHeader, { paddingHorizontal: 24 }]}
                  >
                    <Text style={styles.sectionTitle}>{t("explorer.sectionThemes")}</Text>
                    <Pressable
                      onPress={() =>
                        router.navigate("/categorie/allThemes")
                      }
                    >
                      <Text style={styles.sectionLink}>{t("common.seeAll")}</Text>
                    </Pressable>
                  </View>
                  <View style={[styles.themeGrid, { paddingHorizontal: 24 }]}>
                    {filteredThemes.map((t) => (
                      <ThemeCard
                        key={t.id}
                        item={t}
                        onPress={() =>
                          router.navigate({
                            pathname: "/categorie/allVideos",
                            params: { categoryId: t.id, categoryTitle: t.title },
                          })
                        }
                      />
                    ))}
                  </View>
                </>
              )}

              {/* Parcours — masqués en vue Vidéos */}
              {showParcours && (
                <View
                  style={[
                    styles.sectionHeader,
                    { marginTop: showThemes ? 24 : 0, paddingHorizontal: 24 },
                  ]}
                >
                  <Text style={styles.sectionTitle}>{t("explorer.sectionParcours")}</Text>
                  <Pressable
                    onPress={() =>
                      router.navigate("/categorie/allParcoursScreen")
                    }
                  >
                    <Text style={styles.sectionLink}>{t("common.seeAll")}</Text>
                  </Pressable>
                </View>
              )}
              {showParcours &&
                filteredParcours.map((p) => (
                  <VideoCard
                    key={p.id}
                    item={p}
                    onPress={() => router.navigate({ pathname: "/categorie/parcoursScreen", params: { parcoursId: p.id } } as any)}
                  />
                ))}

              {/* Vidéos — masquées en vue Parcours */}
              {showVideos && (
                <View
                  style={[
                    styles.sectionHeader,
                    { marginTop: showThemes || showParcours ? 24 : 0, paddingHorizontal: 24 },
                  ]}
                >
                  <Text style={styles.sectionTitle}>{t("explorer.sectionTrending")}</Text>
                  <Pressable
                    onPress={() => router.navigate("/categorie/allVideos")}
                  >
                    <Text style={styles.sectionLink}>{t("common.seeAll")}</Text>
                  </Pressable>
                </View>
              )}
              {showVideos &&
                filteredVideos.map((v) => (
                  <VideoCard
                    key={v.id}
                    item={{ ...v, progress: videoProgress[v.id]?.pct ?? 0 }}
                    onPress={() => setSelectedVideo({ id: v.id, url: v.url, title: v.title })}
                    onBookmarkPress={() => toggleVideoSave(v.id)}
                  />
                ))}
            </>
          )}

          <VideoModal
            visible={selectedVideo !== null}
            videoUrl={selectedVideo?.url ?? null}
            title={selectedVideo?.title}
            initialTime={selectedVideo ? videoProgress[selectedVideo.id]?.time : undefined}
            onProgress={handleProgress}
            onClose={() => setSelectedVideo(null)}
          />

          <View style={{ height: 100 }} />
        </ScrollView>
      </LinearGradient>

      <Modal
        visible={filterVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterVisible(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setFilterVisible(false)}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>{t("explorer.filterLevel")}</Text>

            {levelOptions.map((opt) => (
              <Pressable
                key={String(opt.value)}
                style={[styles.filterOption, filterLevel === opt.value && styles.filterOptionActive]}
                onPress={() => { setFilterLevel(opt.value); setFilterVisible(false); }}
              >
                <Text style={[styles.filterOptionText, filterLevel === opt.value && styles.filterOptionTextActive]}>
                  {t(opt.labelKey)}
                </Text>
                {filterLevel === opt.value && (
                  <Feather name="check" size={16} color={color.deepBlue} />
                )}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </SafeScreen>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const CARD_GAP = 12;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: color.bgGradientTop },
  gradient: { flex: 1 },

  // Header
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 24,
    paddingTop: 12,
    marginBottom: 18,
  },
  headerEyebrow: { fontSize: 12, color: color.softGray, marginBottom: 2 },
  headerTitle: {
    fontSize: 27,
    fontWeight: "700",
    color: color.deepBlue,
    letterSpacing: -0.5,
  },
  headerTitleAccent: { fontStyle: "italic", color: "#1A5F9A" },
  filterBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: color.deepBlue,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 4,
  },
  filterBadge: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: color.yellowDark,
    borderWidth: 1.5,
    borderColor: color.deepBlue,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    gap: 10,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(14,43,69,0.12)",
    alignSelf: "center",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: color.deepBlue,
    marginBottom: 8,
  },
  filterOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: color.paleBlue,
  },
  filterOptionActive: {
    backgroundColor: color.yellow,
  },
  filterOptionText: {
    fontSize: 15,
    fontWeight: "500",
    color: color.softGray,
  },
  filterOptionTextActive: {
    color: color.deepBlue,
    fontWeight: "700",
  },

  // Search
  searchWrap: { paddingHorizontal: 24, marginBottom: 14 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    gap: 10,
    borderWidth: 1,
    borderColor: "rgba(14,43,69,0.06)",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 2,
  },
  searchInput: { flex: 1, height: "100%", paddingVertical: 0, fontSize: 14, color: color.deepBlue },

  // Tabs
  tabsRow: {
    flexDirection: "row",
    marginHorizontal: 24,
    borderBottomWidth: 1.5,
    borderBottomColor: "rgba(14,43,69,0.07)",
  },
  tab: {
    paddingTop: 5,
    paddingBottom: 10,
    paddingHorizontal: 5,
    marginRight: 22,
    borderBottomWidth: 2.5,
    borderBottomColor: "transparent",
    marginBottom: -1.5,
  },
  tabActive: { borderBottomColor: color.yellowDark },
  tabText: {
    fontSize: 14,
    fontWeight: "600",
    color: color.deepBlue,
    lineHeight: 20,
    includeFontPadding: false,
  },
  tabTextActive: { color: color.deepBlue },

  // Scroll
  scrollContent: { paddingTop: 22 },

  // Empty state
  emptyState: {
    alignItems: "center",
    paddingTop: 64,
    paddingHorizontal: 40,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: color.deepBlue,
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 13,
    color: color.softGray,
    textAlign: "center",
    lineHeight: 20,
  },

  // Section
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: color.deepBlue,
    letterSpacing: -0.3,
  },
  sectionLink: { fontSize: 12, color: color.softGray, fontWeight: "500" },

  // Theme grid
  themeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: CARD_GAP,
  },
});
