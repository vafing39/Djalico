import { useAuth } from "@/hooks/useAuth";
import { useCguVersion } from "@/hooks/useCguVersion";
import { Redirect, Stack, usePathname, useSegments } from "expo-router";
import { ActivityIndicator, View } from "react-native";

export default function ProtectedLayout() {
  const { session, isLoading, isAdmin, profile, hasAcceptedCgu } = useAuth();
  const { isLoading: cguVersionLoading } = useCguVersion();
  const pathname = usePathname();
  const segments = useSegments();

  if (isLoading || cguVersionLoading || (!!session && hasAcceptedCgu === null)) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!session) return <Redirect href="/login" />;

  // Non-admins must never reach the (admin) route group, no matter how they
  // got there (deep link, guessed URL, stale navigation state).
  if (!isAdmin && (segments as string[]).includes("(admin)")) {
    return <Redirect href="/(protected)/(tabs)" />;
  }

  // Everyone — admins included — must have accepted the current CGU version
  // (checked against cgu_acceptances, not a field on profile — see
  // AuthProvider's hasAcceptedCgu). Accounts created before this flow
  // existed, or before a later CGU update inserted a newer row, have no
  // matching acceptance row yet.
  if (profile && hasAcceptedCgu !== null) {
    if (
      !hasAcceptedCgu &&
      pathname !== "/accept-cgu" &&
      pathname !== "/legal" // reading the CGU text is part of this same flow
    ) {
      return <Redirect href="/(protected)/accept-cgu" />;
    }
    if (hasAcceptedCgu && pathname === "/accept-cgu") {
      return <Redirect href="/(protected)" />;
    }
  }

  // Self-registered students must finish onboarding and be validated by an
  // admin before reaching the app; admins bypass this gate entirely.
  if (!isAdmin && profile) {
    if (profile.status === "onboarding" && pathname !== "/onboarding") {
      return <Redirect href="/(protected)/onboarding" />;
    }
    if (profile.status === "pending_review" && pathname !== "/pending-review") {
      return <Redirect href="/(protected)/pending-review" />;
    }
    if (
      profile.status === "active" &&
      (pathname === "/onboarding" || pathname === "/pending-review")
    ) {
      return <Redirect href="/(protected)/(tabs)" />;
    }
  }

  return (
    <Stack>
      <Stack.Screen name="index"          options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="accept-cgu"     options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="onboarding"     options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="pending-review" options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="(tabs)"         options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="(admin)"        options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="categorie"      options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="changePassword" options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}
