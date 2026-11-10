import * as Sentry from "@sentry/react-native";

// No-ops until EXPO_PUBLIC_SENTRY_DSN is set (locally and as an EAS secret),
// mirroring the RESEND_API_KEY pattern in the notify-user edge function —
// the app behaves identically whether or not crash reporting is configured.
export function initSentry() {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn) return;

  Sentry.init({
    dsn,
    sendDefaultPii: false,
  });
}
