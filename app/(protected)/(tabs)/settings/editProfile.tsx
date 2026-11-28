import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/hooks/useLanguage";
import { StatusBar } from "expo-status-bar";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { Camera, ChevronLeft, Mail, Save, User } from "lucide-react-native";
import React, { useEffect, useMemo, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import SafeScreen from "@/components/SafeScreen";
import { z } from "zod";

function makeProfileSchema(t: (key: string) => string) {
  return z.object({
    name: z.string().trim().min(1, t("admin.settings.profileModal.requiredName")),
  });
}

type ProfileFields = z.infer<ReturnType<typeof makeProfileSchema>>;

const COLORS = {
  deepBlue: "#0E2B45",
  navy: "#103149",
  paleBlue: "#F3F8FB",
  bgGradientTop: "#ECF6FF",
  yellow: "#FFD66B",
  yellowDark: "#F6C04F",
  softGray: "#9AA6B2",
  white: "#FFFFFF",
  border: "#E5E7EB",
  inputBg: "#FAFBFC",
  textMuted: "#6B7280",
  red: "#EF4444",
};

export default function EditProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    profile,
    updateProfile,
    updateProfilePending,
    uploadAvatar,
    uploadAvatarPending,
  } = useAuth();
  const { t } = useLanguage();
  const profileSchema = useMemo(() => makeProfileSchema(t), [t]);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileFields>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: "" },
  });

  useEffect(() => {
    if (profile) {
      reset({ name: profile.name ?? "" });
    }
  }, [profile, reset]);

  const isPickingAvatarRef = useRef(false);

  async function pickAvatar() {
    if (isPickingAvatarRef.current) return;
    isPickingAvatarRef.current = true;
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          t("settings.alert.permissionDenied"),
          t("settings.alert.galleryAccess"),
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (result.canceled || !result.assets[0]) return;
      await uploadAvatar(result.assets[0].uri);
    } catch (err: any) {
      Alert.alert(t("common.error"), err?.message ?? t("settings.alert.cannotUpdatePhoto"));
    } finally {
      isPickingAvatarRef.current = false;
    }
  }

  const onSubmit = handleSubmit(
    async (data) => {
      try {
        await updateProfile({ name: data.name });
        router.back();
      } catch (err: any) {
        Alert.alert(t("common.error"), err?.message ?? t("admin.settings.profileModal.cannotUpdate"));
      }
    },
    (formErrors) => {
      const firstError = Object.values(formErrors)[0];
      if (firstError?.message) {
        AccessibilityInfo.announceForAccessibility(firstError.message as string);
      }
    },
  );

  return (
    <SafeScreen style={styles.container} edges={["left", "right", "bottom"]}>
      <StatusBar style="light" />
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
        >
          <ChevronLeft size={20} color={COLORS.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t("admin.settings.profileModal.title")}</Text>
        <TouchableOpacity
          style={[styles.saveBtn, updateProfilePending && styles.saveBtnDisabled]}
          onPress={onSubmit}
          disabled={updateProfilePending}
        >
          {updateProfilePending ? (
            <ActivityIndicator size="small" color={COLORS.navy} />
          ) : (
            <>
              <Save size={15} color={COLORS.navy} />
              <Text style={styles.saveBtnText}>{t("admin.settings.profileModal.submit")}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Avatar */}
        <View style={styles.avatarSection}>
          <View style={styles.avatarWrapper}>
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <User size={40} color={COLORS.softGray} />
              </View>
            )}
            {uploadAvatarPending && (
              <View style={styles.avatarLoadingOverlay}>
                <ActivityIndicator size="small" color={COLORS.white} />
              </View>
            )}
          </View>
          <TouchableOpacity
            style={[styles.cameraBtn, uploadAvatarPending && { opacity: 0.5 }]}
            onPress={pickAvatar}
            disabled={uploadAvatarPending}
          >
            {uploadAvatarPending ? (
              <ActivityIndicator size="small" color={COLORS.white} />
            ) : (
              <Camera size={16} color={COLORS.white} />
            )}
          </TouchableOpacity>
        </View>

        {/* Role badge */}
        {profile?.role && (
          <View style={styles.roleBadgeWrapper}>
            <View style={styles.roleBadge}>
              <Text style={styles.roleBadgeText}>
                {t(`settings.role.${profile.role}`)}
              </Text>
            </View>
          </View>
        )}

        {/* Form */}
        <View style={styles.form}>
          <View style={styles.field}>
            <Text style={styles.label}>{t("admin.settings.profileModal.fullName")}</Text>
            <View style={[styles.inputRow, errors.name && styles.inputRowError]}>
              <User size={16} color={COLORS.textMuted} />
              <Controller
                control={control}
                name="name"
                render={({ field: { value, onChange, onBlur } }) => (
                  <TextInput
                    style={styles.input}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    placeholder={t("admin.settings.profileModal.namePlaceholder")}
                    placeholderTextColor={COLORS.textMuted}
                    autoCapitalize="words"
                  />
                )}
              />
            </View>
            {errors.name && (
              <Text style={styles.fieldError}>{errors.name.message}</Text>
            )}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{t("admin.settings.profileModal.emailLabel")}</Text>
            <View style={[styles.inputRow, styles.inputRowDisabled]}>
              <Mail size={16} color={COLORS.softGray} />
              <Text style={styles.inputDisabled}>{profile?.email ?? ""}</Text>
            </View>
            <Text style={styles.hint}>{t("admin.settings.profileModal.emailHint")}</Text>
          </View>
        </View>
      </ScrollView>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgGradientTop,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    backgroundColor: COLORS.deepBlue,
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.12)",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.white,
    textAlign: "center",
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.yellowDark,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.navy,
  },
  scroll: {
    paddingBottom: 40,
  },
  avatarSection: {
    alignItems: "center",
    marginTop: 32,
    marginBottom: 12,
    position: "relative",
  },
  avatarWrapper: { position: "relative" },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 3,
    borderColor: COLORS.white,
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: COLORS.paleBlue,
    borderWidth: 3,
    borderColor: COLORS.white,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarLoadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 50,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
  },
  cameraBtn: {
    position: "absolute",
    bottom: 0,
    left: "50%",
    marginLeft: 24,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.yellowDark,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  roleBadgeWrapper: {
    alignItems: "center",
    marginBottom: 28,
  },
  roleBadge: {
    backgroundColor: COLORS.yellowDark,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 20,
  },
  roleBadgeText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.navy,
  },
  form: {
    paddingHorizontal: 20,
    gap: 20,
  },
  field: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.navy,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 10,
  },
  inputRowDisabled: {
    backgroundColor: COLORS.inputBg,
  },
  inputRowError: {
    borderColor: COLORS.red,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: COLORS.deepBlue,
  },
  inputDisabled: {
    flex: 1,
    fontSize: 15,
    color: COLORS.softGray,
  },
  hint: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  fieldError: {
    fontSize: 12,
    color: COLORS.red,
    fontWeight: "500",
  },
});
