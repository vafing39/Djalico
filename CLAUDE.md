# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
yarn start          # start Expo dev server
expo run:ios        # build and run on iOS simulator
expo run:android    # build and run on Android emulator
expo lint           # run ESLint
```

## Architecture

**Djalico** is an Expo / React Native app for online music education, backed by Supabase (Postgres, Auth, Storage, Edge Functions — see `utils/supabase.ts`). Package manager is **yarn**. Routing uses **expo-router** (file-based).

### Route tree

```
app/
├── _layout.tsx              # Root: QueryClientProvider + LanguageProvider + CguVersionProvider + AuthProvider, then the data-context providers (category/instructor/video/parcours/course/user/lesson/saved)
├── login.tsx                # Login screen
└── (protected)/
    ├── _layout.tsx          # Auth gate (Stack): session + profile status (onboarding/pending_review/active) + CGU-acceptance gating, via useAuth()/useCguVersion()
    ├── (tabs)/              # User tab bar: Accueil, Explorer, Mes cours, Sauvegardes, Profil
    ├── (admin)/             # Admin tab bar: Home, Gestion vidéo, Gestion utilisateur, Settings
    └── categorie/           # Browse screens: allParcoursScreen, parcoursScreen, allVideos
```

### Contexts

| File                            | Purpose                                                                                              |
| -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `contexts/authContext.tsx`      | `session`, `profile`, `isAdmin`, `isLoading`, `hasAcceptedCgu`, plus `login`/`register`/`logOut`/`acceptCgu`/etc. mutations — wraps Supabase Auth, session persisted via AsyncStorage |
| `contexts/LanguageContext.tsx`  | `t(key)` i18n helper, supports fr/en (see `constants/translations.ts`), persisted to AsyncStorage    |
| `contexts/cguVersionContext.tsx`| Current CGU version/content from `cgu_versions`; mounted above `AuthProvider`, which consumes it     |

### Color system

Use `config/color.tsx` (named export `color`) for all brand colors in user-facing screens. The admin area defines its own local `COLORS` constants inline. `constants/Colors.ts` is for the light/dark theme system used by expo-router defaults.

### VideoModal

`components/VideoModal.tsx` handles two video types:

- **YouTube URLs** — detected by regex, rendered with `react-native-youtube-iframe`
- **Direct URLs** (mp4, m3u8…) — rendered with `expo-video`'s `VideoView`

### Forms

All forms in the app use **react-hook-form** (`useForm`) paired with **zod** via `@hookform/resolvers/zod` — never hand-rolled `useState` per field + manual `schema.safeParse()` on submit. The established pattern:

- Define the schema with a `makeXSchema(t)` factory (as before) so validation messages stay reactive to language changes, and derive the field type with `z.infer<...>`.
- `useForm<Fields>({ resolver: zodResolver(schema), defaultValues })`, submit via `handleSubmit(onValid, onInvalid)`.
- Wire each input with `<Controller control={control} name="..." render={({ field }) => <Input value={field.value} onChangeText={field.onChange} .../>} />`.
- For a shared component that takes several independent value/setter props at once (e.g. `CategoryLevelPickers`, `DurationField`, `CourseForm`), bridge it with `useController` per field instead of nesting `Controller`s — see the `CategoryLevelPickerFields`/`DurationFields`/`CourseFormFields` helpers in the admin modals for the pattern.
- For array fields used as a selection list (e.g. instrument chips, linked-courses checklist), wrap the whole list in one `Controller` and drive `selected`/toggle logic off `field.value`/`field.onChange` — don't use RHF's `watch()` for this (it trips the `react-hooks/incompatible-library` lint rule); prefer `Controller`/`useController` reads over `watch()` throughout.
- Async default values (e.g. editing an existing record) are populated via `reset(values)` in a `useEffect`, not `useState` initializers.
- When a manual per-field error UI isn't already wired up (older admin modals), fall back to showing the first `handleSubmit` invalid-callback error via `Alert.alert` rather than adding new inline error UI.

### Components/Archives

`components/Archives/` holds old default Expo template components. They are kept for reference but should not be used in new screens. The exception is `HapticTab`, which is still imported by both tab `_layout.tsx` files.

### Current state / known gaps

- No crash/error reporting SDK (Sentry, etc.) is wired up — a production crash is currently invisible to the developer.
- The `notify-user` Edge Function (sign-in alert / password-changed email) requires a `RESEND_API_KEY` secret set via `supabase secrets set` or the Dashboard — it no-ops silently if unset, so confirm it's configured if those emails are expected to send.
- `videos`/`courses`/`parcours` RLS policies require an authenticated session even for `published` rows — logged-out users can't browse the catalog before signing up. Confirm this matches intended product behavior.

### Prerequisite

- Always ask for validation before implementation
- Always use Tanstack query for interaction that necessite awit and promises. They should always be in the approprieted context
- Always use react-hook-form (+ `@hookform/resolvers/zod`) for forms — see "Forms" under Architecture
