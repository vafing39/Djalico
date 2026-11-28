import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Link, router } from "expo-router";
import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import SafeScreen from "@/components/SafeScreen";
import { z } from "zod";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/hooks/useLanguage";
import { color } from "@/config/color";
import { isStrongPassword } from "@/utils/passwordRules";

function makeRegisterSchema(t: (key: string) => string) {
  return z
    .object({
      name: z.string().min(1, t("register.nameRequired")),
      email: z
        .string()
        .min(1, t("register.emailRequired"))
        .email(t("register.emailInvalid")),
      password: z
        .string()
        .min(1, t("register.passwordRequired"))
        .refine(isStrongPassword, t("password.rule")),
      confirmPassword: z.string().min(1, t("register.passwordRequired")),
      acceptCgu: z.boolean().refine((v) => v === true, {
        message: t("register.cguRequired"),
      }),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: t("register.passwordMismatch"),
      path: ["confirmPassword"],
    });
}

type RegisterFields = z.infer<ReturnType<typeof makeRegisterSchema>>;

export default function RegisterScreen() {
  const { register, registerPending, registerError } = useAuth();
  const { t } = useLanguage();
  const registerSchema = useMemo(() => makeRegisterSchema(t), [t]);

  const [showPassword, setShowPassword] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFields>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptCgu: false,
    },
    mode: "onChange",
  });

  const onSubmit = handleSubmit(
    (data) => register(data),
    (formErrors) => {
      const firstError = Object.values(formErrors)[0];
      if (firstError?.message) {
        AccessibilityInfo.announceForAccessibility(firstError.message as string);
      }
    },
  );

  return (
    <LinearGradient
      colors={["#060F1A", color.deepBlue]}
      style={styles.gradient}
    >
      <SafeScreen style={styles.safe}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
        >
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.card}>
              <>
                <Text style={styles.cardTitle}>{t("register.title")}</Text>
                <Text style={styles.subtitle}>{t("register.subtitle")}</Text>

                  {registerError && (
                    <View style={styles.serverError}>
                      <Ionicons
                        name="alert-circle-outline"
                        size={16}
                        color="#B91C1C"
                      />
                      <Text style={styles.serverErrorText}>
                        {registerError}
                      </Text>
                    </View>
                  )}

                  <View style={styles.field}>
                    <Text style={styles.label}>{t("register.nameLabel")}</Text>
                    <View
                      style={[
                        styles.inputWrap,
                        !!errors.name && styles.inputWrapError,
                      ]}
                    >
                      <Ionicons
                        name="person-outline"
                        size={18}
                        color={color.softGray}
                        style={styles.inputIcon}
                      />
                      <Controller
                        control={control}
                        name="name"
                        render={({ field: { value, onChange, onBlur } }) => (
                          <TextInput
                            style={styles.input}
                            placeholder={t("register.namePlaceholder")}
                            placeholderTextColor={color.softGray}
                            value={value}
                            onChangeText={onChange}
                            onBlur={onBlur}
                            autoCapitalize="words"
                            returnKeyType="next"
                          />
                        )}
                      />
                    </View>
                    {errors.name && (
                      <Text style={styles.fieldError}>{errors.name.message}</Text>
                    )}
                  </View>

                  <View style={styles.field}>
                    <Text style={styles.label}>
                      {t("register.emailLabel")}
                    </Text>
                    <View
                      style={[
                        styles.inputWrap,
                        !!errors.email && styles.inputWrapError,
                      ]}
                    >
                      <Ionicons
                        name="mail-outline"
                        size={18}
                        color={color.softGray}
                        style={styles.inputIcon}
                      />
                      <Controller
                        control={control}
                        name="email"
                        render={({ field: { value, onChange, onBlur } }) => (
                          <TextInput
                            style={styles.input}
                            placeholder={t("register.emailPlaceholder")}
                            placeholderTextColor={color.softGray}
                            value={value}
                            onChangeText={onChange}
                            onBlur={onBlur}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                            returnKeyType="next"
                          />
                        )}
                      />
                    </View>
                    {errors.email && (
                      <Text style={styles.fieldError}>{errors.email.message}</Text>
                    )}
                  </View>

                  <View style={styles.field}>
                    <Text style={styles.label}>
                      {t("register.passwordLabel")}
                    </Text>
                    <View
                      style={[
                        styles.inputWrap,
                        !!errors.password && styles.inputWrapError,
                      ]}
                    >
                      <Ionicons
                        name="lock-closed-outline"
                        size={18}
                        color={color.softGray}
                        style={styles.inputIcon}
                      />
                      <Controller
                        control={control}
                        name="password"
                        render={({ field: { value, onChange, onBlur } }) => (
                          <TextInput
                            style={styles.input}
                            placeholder={t("register.passwordPlaceholder")}
                            placeholderTextColor={color.softGray}
                            value={value}
                            onChangeText={onChange}
                            onBlur={onBlur}
                            secureTextEntry={!showPassword}
                            returnKeyType="next"
                          />
                        )}
                      />
                      <Pressable
                        onPress={() => setShowPassword((v) => !v)}
                        hitSlop={{ top: 12, bottom: 12, left: 8, right: 12 }}
                        style={styles.eyeBtn}
                        accessibilityRole="button"
                        accessibilityLabel={t(showPassword ? "password.hide" : "password.show")}
                      >
                        <Ionicons
                          name={showPassword ? "eye-off-outline" : "eye-outline"}
                          size={18}
                          color={color.softGray}
                        />
                      </Pressable>
                    </View>
                    {errors.password ? (
                      <Text style={styles.fieldError}>{errors.password.message}</Text>
                    ) : (
                      <Text style={styles.fieldHint}>{t("password.rule")}</Text>
                    )}
                  </View>

                  <View style={styles.field}>
                    <Text style={styles.label}>
                      {t("register.confirmPasswordLabel")}
                    </Text>
                    <View
                      style={[
                        styles.inputWrap,
                        !!errors.confirmPassword && styles.inputWrapError,
                      ]}
                    >
                      <Ionicons
                        name="lock-closed-outline"
                        size={18}
                        color={color.softGray}
                        style={styles.inputIcon}
                      />
                      <Controller
                        control={control}
                        name="confirmPassword"
                        render={({ field: { value, onChange, onBlur } }) => (
                          <TextInput
                            style={styles.input}
                            placeholder={t("register.passwordPlaceholder")}
                            placeholderTextColor={color.softGray}
                            value={value}
                            onChangeText={onChange}
                            onBlur={onBlur}
                            secureTextEntry={!showPassword}
                            returnKeyType="done"
                            onSubmitEditing={onSubmit}
                          />
                        )}
                      />
                    </View>
                    {errors.confirmPassword && (
                      <Text style={styles.fieldError}>
                        {errors.confirmPassword.message}
                      </Text>
                    )}
                  </View>

                  <View style={styles.field}>
                    <Controller
                      control={control}
                      name="acceptCgu"
                      render={({ field: { value, onChange } }) => (
                        <Pressable
                          style={styles.cguRow}
                          onPress={() => onChange(!value)}
                          hitSlop={4}
                        >
                          <View
                            style={[
                              styles.checkbox,
                              value && styles.checkboxChecked,
                            ]}
                          >
                            {value && (
                              <Ionicons
                                name="checkmark"
                                size={14}
                                color="#FFFFFF"
                              />
                            )}
                          </View>
                          <Text style={styles.cguText}>
                            {t("register.cguPrefix")}
                            <Text
                              style={styles.cguLink}
                              onPress={() =>
                                router.push({
                                  pathname: "/legal",
                                  params: { type: "cgu" },
                                })
                              }
                            >
                              {t("register.cguLink")}
                            </Text>
                          </Text>
                        </Pressable>
                      )}
                    />
                    {errors.acceptCgu && (
                      <Text style={styles.fieldError}>
                        {errors.acceptCgu.message}
                      </Text>
                    )}
                  </View>

                  <Pressable
                    style={({ pressed }) => [
                      styles.btn,
                      pressed && styles.btnPressed,
                    ]}
                    onPress={onSubmit}
                    disabled={registerPending}
                  >
                    {registerPending ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <>
                        <Text style={styles.btnText}>
                          {t("register.submit")}
                        </Text>
                        <Ionicons
                          name="arrow-forward"
                          size={18}
                          color={color.deepBlue}
                        />
                      </>
                    )}
                  </Pressable>

                  <View style={styles.footerRow}>
                    <Text style={styles.footerText}>
                      {t("register.alreadyAccount")}
                    </Text>
                    <Link href="/login" asChild>
                      <Pressable hitSlop={8}>
                        <Text style={styles.linkText}>
                          {t("register.loginLink")}
                        </Text>
                      </Pressable>
                    </Link>
                  </View>
                </>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeScreen>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 40,
    gap: 20,
  },

  backBtn: {
    alignSelf: "flex-start",
    marginTop: 8,
    marginLeft: 24,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    gap: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 28,
    elevation: 10,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: color.deepBlue,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    color: color.softGray,
    lineHeight: 20,
    textAlign: "center",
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
  },
  serverErrorText: {
    flex: 1,
    fontSize: 13,
    color: "#B91C1C",
    fontWeight: "500",
  },

  field: { gap: 7 },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: color.deepBlue,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: color.paleBlue,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    paddingHorizontal: 14,
    height: 52,
  },
  inputWrapError: {
    borderColor: "#EF4444",
    backgroundColor: "#FFF5F5",
  },
  inputIcon: { marginRight: 10 },
  input: {
    flex: 1,
    fontSize: 15,
    color: color.deepBlue,
    height: "100%",
  },
  eyeBtn: { paddingLeft: 8 },
  fieldError: {
    fontSize: 12,
    color: "#EF4444",
    fontWeight: "500",
    marginLeft: 2,
  },
  fieldHint: {
    fontSize: 12,
    color: color.softGray,
    marginLeft: 2,
  },

  cguRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#D1D9E0",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: color.deepBlue,
    borderColor: color.deepBlue,
  },
  cguText: {
    flex: 1,
    fontSize: 13,
    color: color.softGray,
    lineHeight: 19,
  },
  cguLink: {
    color: color.deepBlue,
    fontWeight: "700",
  },

  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: color.yellowDark,
    borderRadius: 14,
    height: 54,
    marginTop: 4,
    shadowColor: color.yellowDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 4,
  },
  btnPressed: { opacity: 0.85 },
  btnText: {
    fontSize: 16,
    fontWeight: "700",
    color: color.deepBlue,
    letterSpacing: 0.3,
  },

  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginTop: 4,
  },
  footerText: {
    fontSize: 13,
    color: color.softGray,
  },
  linkBtn: { alignSelf: "center", marginTop: 4 },
  linkText: {
    fontSize: 13,
    fontWeight: "700",
    color: color.deepBlue,
  },
});
