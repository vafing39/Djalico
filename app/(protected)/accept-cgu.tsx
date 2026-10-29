import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import SafeScreen from "@/components/SafeScreen";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/hooks/useLanguage";
import { color } from "@/config/color";

export default function AcceptCguScreen() {
  const { acceptCgu, acceptCguPending, logOut } = useAuth();
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);

  async function handleAccept() {
    setError(null);
    try {
      await acceptCgu();
    } catch (err: any) {
      setError(err?.message ?? null);
    }
  }

  return (
    <LinearGradient colors={["#060F1A", color.deepBlue]} style={styles.gradient}>
      <SafeScreen style={styles.safe}>
        <View style={styles.content}>
          <View style={styles.card}>
            <Ionicons name="document-text-outline" size={48} color={color.yellowDark} />
            <Text style={styles.title}>{t("acceptCgu.title")}</Text>
            <Text style={styles.body}>{t("acceptCgu.body")}</Text>

            <Pressable
              style={styles.readLinkBtn}
              onPress={() => router.push({ pathname: "/legal", params: { type: "cgu" } })}
            >
              <Text style={styles.readLinkText}>{t("acceptCgu.readLink")}</Text>
            </Pressable>

            {error && (
              <View style={styles.serverError}>
                <Ionicons name="alert-circle-outline" size={16} color="#B91C1C" />
                <Text style={styles.serverErrorText}>{error}</Text>
              </View>
            )}

            <Pressable
              style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
              onPress={handleAccept}
              disabled={acceptCguPending}
            >
              {acceptCguPending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.btnText}>{t("acceptCgu.accept")}</Text>
              )}
            </Pressable>

            <Pressable style={styles.linkBtn} onPress={() => logOut()}>
              <Text style={styles.linkText}>{t("acceptCgu.logout")}</Text>
            </Pressable>
          </View>
        </View>
      </SafeScreen>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  safe: { flex: 1 },
  content: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 28,
    gap: 14,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 28,
    elevation: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: color.deepBlue,
    textAlign: "center",
  },
  body: {
    fontSize: 14,
    color: color.softGray,
    lineHeight: 20,
    textAlign: "center",
  },
  readLinkBtn: { marginTop: -4 },
  readLinkText: {
    fontSize: 13,
    fontWeight: "700",
    color: color.deepBlue,
    textDecorationLine: "underline",
  },
  serverError: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#FECACA",
    alignSelf: "stretch",
  },
  serverErrorText: {
    flex: 1,
    fontSize: 13,
    color: "#B91C1C",
    fontWeight: "500",
  },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: color.yellowDark,
    borderRadius: 14,
    height: 50,
    paddingHorizontal: 20,
    marginTop: 6,
    alignSelf: "stretch",
  },
  btnPressed: { opacity: 0.85 },
  btnText: {
    fontSize: 15,
    fontWeight: "700",
    color: color.deepBlue,
  },
  linkBtn: { marginTop: 2 },
  linkText: {
    fontSize: 13,
    fontWeight: "600",
    color: color.softGray,
  },
});
