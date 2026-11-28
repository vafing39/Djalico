declare namespace NodeJS {
  interface ProcessEnv {
    EXPO_PUBLIC_SUPABASE_URL: string;
    EXPO_PUBLIC_SUPABASE_ANON_KEY: string;
    EXPO_PUBLIC_TEST_EMAIL: string;
    EXPO_PUBLIC_TEST_PASSWORD: string;
    EXPO_PUBLIC_SENTRY_DSN?: string;
  }
}
