// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // supabase/functions are Deno Edge Functions, not part of the app bundle
    ignores: ['dist/*', 'supabase/functions/**'],
  },
]);
