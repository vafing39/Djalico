import { Tabs } from "expo-router";

import { HapticTab } from "@/components/Archives/HapticTab";
import { IconSymbol } from "@/components/ui/IconSymbol";
import { color } from "@/config/adminTheme";
import { useLanguage } from "@/hooks/useLanguage";

export default function AdminLayout() {
  const { t } = useLanguage();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: "#FFFFFF",
        tabBarInactiveTintColor: "rgba(255,255,255,0.55)",
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarStyle: { backgroundColor: color.navy, borderTopWidth: 0 },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: t("admin.tabs.home"),
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="house.fill" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="gestionVideo"
        options={{
          title: t("admin.tabs.videos"),
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="play.rectangle.fill" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="gestionCours"
        options={{
          title: t("admin.tabs.courses"),
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="book.fill" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="gestionParcours"
        options={{
          title: t("admin.tabs.parcours"),
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="map.fill" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="gestionUser"
        options={{
          title: t("admin.tabs.users"),
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="person.badge.plus.fill" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="setting"
        options={{
          title: t("admin.tabs.settings"),
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="gearshape.fill" color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
