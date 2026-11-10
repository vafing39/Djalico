import { supabase } from "@/utils/supabase";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Session } from "@supabase/supabase-js";
import { File } from "expo-file-system";
import { router } from "expo-router";
import { createContext, PropsWithChildren, useEffect, useState } from "react";
import type { UserProfile, UpdateProfileInput, OnboardingInput } from "@/types";
import { guessImageFile } from "@/utils/fileTypes";
import { useCguVersion } from "@/hooks/useCguVersion";

export type { UserProfile, UpdateProfileInput };

type AuthType = {
  session: Session | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isProfessor: boolean;
  isStaff: boolean;
  isLoading: boolean;
  hasAcceptedCgu: boolean | null;
  login: (credentials: { email: string; password: string }) => void;
  loginPending: boolean;
  loginError: string | null;
  register: (input: { name: string; email: string; password: string }) => void;
  registerPending: boolean;
  registerError: string | null;
  verifyEmailOtp: (input: { email: string; token: string }) => Promise<void>;
  verifyEmailOtpPending: boolean;
  resendEmailConfirmation: (email: string) => void;
  resendEmailConfirmationPending: boolean;
  requestPasswordReset: (email: string) => void;
  requestPasswordResetPending: boolean;
  requestPasswordResetError: string | null;
  requestPasswordResetSuccess: boolean;
  resetRequestPasswordReset: () => void;
  verifyPasswordResetOtp: (input: { email: string; token: string }) => Promise<void>;
  verifyPasswordResetOtpPending: boolean;
  logOut: () => void;
  logoutPending: boolean;
  deleteAccount: () => Promise<void>;
  deleteAccountPending: boolean;
  refreshProfile: () => void;
  completeOnboarding: (input: OnboardingInput) => Promise<void>;
  completeOnboardingPending: boolean;
  updateProfile: (input: UpdateProfileInput) => Promise<void>;
  updateProfilePending: boolean;
  acceptCgu: () => Promise<void>;
  acceptCguPending: boolean;
  updateEmail: (newEmail: string) => Promise<void>;
  updateEmailPending: boolean;
  updatePassword: (newPassword: string) => Promise<void>;
  updatePasswordPending: boolean;
  uploadAvatar: (localUri: string) => Promise<void>;
  uploadAvatarPending: boolean;
};

export const AuthContext = createContext<AuthType | undefined>(undefined);

// Landing route per role: admins get the dashboard, professors (staff without
// the admin-only Home/Gestion utilisateur tabs) start on content management.
export function homeRouteFor(role: UserProfile["role"] | undefined) {
  if (role === "admin") return "/(protected)/(admin)/home" as const;
  if (role === "professeur") return "/(protected)/(admin)/gestionVideo" as const;
  return "/(protected)/(tabs)" as const;
}

const profileQueryOptions = (userId: string) => ({
  queryKey: ["profile", userId],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("users")
      .select("name, email, avatar_url, role, level, status")
      .eq("id", userId)
      .single();
    if (error) throw error;
    return data as UserProfile;
  },
});

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const queryClient = useQueryClient();
  const { id: cguVersionId } = useCguVersion();

  useEffect(() => {
    // onAuthStateChange fires an INITIAL_SESSION event exactly once on
    // subscribe with the persisted session (or null), so a separate
    // getSession() call is redundant and was racing this listener —
    // whichever resolved last would silently overwrite the other's session.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      setSessionLoading(false);
      if (event === "USER_UPDATED" && session?.user?.id) {
        // Re-fetch the profile once a pending email/attribute change is
        // confirmed, so `profile.email` doesn't silently drift from the
        // auth email.
        queryClient.invalidateQueries({
          queryKey: ["profile", session.user.id],
        });
      }
    });

    return () => subscription.unsubscribe();
  }, [queryClient]);

  const { data: profile, isLoading: profileLoading } = useQuery({
    ...profileQueryOptions(session?.user?.id ?? ""),
    enabled: !!session?.user?.id,
  });

  // Has the current user accepted the current CGU version? Lives in its own
  // table (cgu_acceptances) rather than as a field on profile, so it keeps a
  // full history instead of a single overwritten value — see cguAcceptances
  // migration. null = still resolving (unknown session/version or in-flight
  // query), used by (protected)/_layout.tsx to hold the gate until settled.
  const {
    data: hasAcceptedCguData,
    isLoading: cguAcceptanceLoading,
  } = useQuery({
    queryKey: ["cgu-acceptance", session?.user?.id, cguVersionId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cgu_acceptances")
        .select("id")
        .eq("user_id", session!.user.id)
        .eq("cgu_version_id", cguVersionId!)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
    enabled: !!session?.user?.id && !!cguVersionId,
  });
  const hasAcceptedCgu =
    !!session?.user?.id && !!cguVersionId
      ? cguAcceptanceLoading
        ? null
        : hasAcceptedCguData ?? null
      : null;

  //General state for admin and login
  const isAdmin = profile?.role === "admin";
  const isProfessor = profile?.role === "professeur";
  const isStaff = isAdmin || isProfessor;
  // profileLoading (react-query's isLoading = isPending && isFetching) can
  // briefly read false the instant `session` flips truthy — the profile
  // query's `enabled` just turned on and hasn't started fetching yet — even
  // though `profile` itself is still undefined. Checking the raw data too
  // keeps the gate screens (index.tsx, this layout) waiting until the
  // profile has actually arrived, instead of routing once off a stale
  // "not loading" read and never re-checking onboarding/pending_review
  // status.
  const isLoading =
    sessionLoading || (!!session && (profileLoading || profile === undefined));

  // Fire-and-forget transactional notification (sign-in alert / password-
  // changed confirmation) — never blocks or fails the action that triggers
  // it, e.g. if RESEND_API_KEY isn't configured yet.
  function notifyUser(type: "signin" | "password_changed") {
    supabase.functions.invoke("notify-user", { body: { type } }).catch(() => {});
  }

  //Connection de l'utilisateur
  const {
    mutate: login,
    isPending: loginPending,
    error: loginMutationError,
  } = useMutation({
    mutationFn: async ({
      email,
      password,
    }: {
      email: string;
      password: string;
    }) => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      // Fetched here so a failure surfaces as a login error instead of
      // leaving the user stuck post-signIn with no session and no feedback.
      const profile = await queryClient.fetchQuery(
        profileQueryOptions(data.user.id),
      );
      return { session: data.session, profile };
    },
    onSuccess: ({ session, profile }) => {
      setSession(session);
      notifyUser("signin");
      router.replace(homeRouteFor(profile?.role));
    },
  });

  // Création de compte (auto-connexion si aucune confirmation email n'est requise,
  // sinon redirection vers /verify-email pour saisir le code reçu par email)
  const {
    mutate: register,
    isPending: registerPending,
    error: registerMutationError,
  } = useMutation({
    mutationFn: async ({
      name,
      email,
      password,
    }: {
      name: string;
      email: string;
      password: string;
    }) => {
      // cgu_version_id travels through raw_user_meta_data and is written by
      // the handle_new_user() DB trigger (SECURITY DEFINER), which inserts
      // the matching row into cgu_acceptances at the same time it creates
      // the public.users row — a client-side insert right here would be
      // silently blocked by RLS whenever email confirmation is required,
      // since no session/JWT exists yet at this point.
      if (!cguVersionId) {
        throw new Error("Version des CGU indisponible, réessayez.");
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name,
            cgu_version_id: cguVersionId,
          },
        },
      });
      if (error) throw error;
      if (!data.session) return { session: null, profile: null };
      // Fetched here so a failure surfaces as a register error instead of
      // leaving the user stuck post-signUp with no session and no feedback.
      const profile = await queryClient.fetchQuery(
        profileQueryOptions(data.user!.id),
      );
      return { session: data.session, profile };
    },
    onSuccess: ({ session, profile }, variables) => {
      if (!session) {
        router.replace({
          pathname: "/verify-email",
          params: { email: variables.email },
        });
        return;
      }
      setSession(session);
      router.replace(homeRouteFor(profile?.role));
    },
  });

  // Vérification du code de confirmation d'inscription reçu par email
  const {
    mutateAsync: verifyEmailOtpMutation,
    isPending: verifyEmailOtpPending,
  } = useMutation({
      mutationFn: async ({
        email,
        token,
      }: {
        email: string;
        token: string;
      }) => {
        const { data, error } = await supabase.auth.verifyOtp({
          email,
          token,
          type: "signup",
        });
        if (error) throw error;
        if (!data.session) {
          throw new Error("Session introuvable.");
        }
        const profile = await queryClient.fetchQuery(
          profileQueryOptions(data.user!.id),
        );
        return { session: data.session, profile };
      },
      onSuccess: ({ session, profile }) => {
        setSession(session);
        router.replace(homeRouteFor(profile?.role));
      },
    });
  async function verifyEmailOtp(input: { email: string; token: string }) {
    await verifyEmailOtpMutation(input);
  }

  // Renvoi de l'email de confirmation d'inscription
  const {
    mutate: resendEmailConfirmation,
    isPending: resendEmailConfirmationPending,
  } = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await supabase.auth.resend({ type: "signup", email });
      if (error) throw error;
    },
  });

  // Demande de réinitialisation du mot de passe (envoi du code par email)
  const {
    mutate: requestPasswordReset,
    reset: resetRequestPasswordReset,
    isPending: requestPasswordResetPending,
    error: requestPasswordResetMutationError,
    isSuccess: requestPasswordResetSuccess,
  } = useMutation({
    mutationFn: async (email: string) => {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) throw error;
    },
    onSuccess: (_data, email) => {
      router.replace({ pathname: "/reset-password", params: { email } });
    },
  });

  // Vérification du code OTP reçu par email pour établir la session de récupération
  const {
    mutateAsync: verifyPasswordResetOtp,
    isPending: verifyPasswordResetOtpPending,
  } = useMutation({
    mutationFn: async ({
      email,
      token,
    }: {
      email: string;
      token: string;
    }) => {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: "recovery",
      });
      if (error) throw error;
      if (!data.session) {
        throw new Error("Session de récupération introuvable.");
      }
      setSession(data.session);
    },
  });

  function refreshProfile() {
    if (session?.user?.id) {
      queryClient.invalidateQueries({ queryKey: ["profile", session.user.id] });
    }
  }

  // Soumission du formulaire d'onboarding (passe le statut à "pending_review")
  const {
    mutateAsync: completeOnboarding,
    isPending: completeOnboardingPending,
  } = useMutation({
    mutationFn: async (input: OnboardingInput) => {
      if (!session?.user?.id) throw new Error("Non connecté.");

      // Instruments are written first, and the status flip to
      // "pending_review" happens last, so a failure never leaves the
      // profile silently stuck in review with no instruments and no way
      // back to /onboarding. Delete-then-insert (matching
      // userContext.tsx's updateUserInstruments) keeps this idempotent so
      // a retry after a partial failure doesn't hit a duplicate-key error.
      const { error: deleteError } = await supabase
        .from("user_instruments")
        .delete()
        .eq("user_id", session.user.id);
      if (deleteError) throw deleteError;

      const { error: instrumentsError } = await supabase
        .from("user_instruments")
        .insert(
          input.instrumentCategoryIds.map((categoryId) => ({
            user_id: session.user.id,
            category_id: categoryId,
          })),
        );
      if (instrumentsError) throw instrumentsError;

      const { error } = await supabase
        .from("users")
        .update({
          birth_date: input.birthDate,
          phone: input.phone,
          learning_goal: input.learningGoal,
          requested_level: input.requestedLevel,
          status: "pending_review",
        })
        .eq("id", session.user.id);
      if (error) throw error;
    },
    onSuccess: refreshProfile,
  });

  const { mutateAsync: updateProfile, isPending: updateProfilePending } =
    useMutation({
      mutationFn: async (input: UpdateProfileInput) => {
        if (!session?.user?.id) throw new Error("Non connecté.");
        const { error } = await supabase
          .from("users")
          .update({ name: input.name })
          .eq("id", session.user.id);
        if (error) throw error;
      },
      onSuccess: () => {
        if (session?.user?.id) {
          queryClient.invalidateQueries({
            queryKey: ["profile", session.user.id],
          });
        }
      },
    });

  // (Ré)acceptation des CGU — version actuelle (depuis cgu_versions), pour un
  // compte déjà authentifié (contrairement à l'inscription, RLS "update own"
  // s'applique bien ici puisqu'une session existe déjà).
  const { mutateAsync: acceptCgu, isPending: acceptCguPending } = useMutation(
    {
      mutationFn: async () => {
        if (!session?.user?.id) throw new Error("Non connecté.");
        if (!cguVersionId)
          throw new Error("Version des CGU indisponible, réessayez.");
        const { error } = await supabase.from("cgu_acceptances").upsert(
          { user_id: session.user.id, cgu_version_id: cguVersionId },
          { onConflict: "user_id,cgu_version_id" },
        );
        if (error) throw error;
      },
      onSuccess: () => {
        if (session?.user?.id) {
          queryClient.invalidateQueries({
            queryKey: ["cgu-acceptance", session.user.id, cguVersionId],
          });
        }
      },
    },
  );

  const { mutateAsync: updateEmail, isPending: updateEmailPending } =
    useMutation({
      mutationFn: async (newEmail: string) => {
        const { error } = await supabase.auth.updateUser({ email: newEmail });
        if (error) throw error;
      },
    });

  const { mutateAsync: uploadAvatar, isPending: uploadAvatarPending } =
    useMutation({
      mutationFn: async (localUri: string) => {
        if (!session?.user?.id) throw new Error("Non connecté.");
        const arrayBuffer = await new File(localUri).arrayBuffer();
        const { ext, contentType } = guessImageFile(localUri);
        const path = `avatars/${session.user.id}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("image")
          .upload(path, arrayBuffer, { upsert: true, contentType });
        if (uploadError) throw uploadError;
        const {
          data: { publicUrl },
        } = supabase.storage.from("image").getPublicUrl(path);
        // Cache-bust: the storage path is stable across uploads (upsert),
        // so without a unique query param the Image component keeps
        // serving the previously cached bytes for that same URL.
        const cacheBustedUrl = `${publicUrl}?updatedAt=${Date.now()}`;
        const { error: updateError } = await supabase
          .from("users")
          .update({ avatar_url: cacheBustedUrl })
          .eq("id", session.user.id);
        if (updateError) throw updateError;
      },
      onSuccess: () => {
        if (session?.user?.id) {
          queryClient.invalidateQueries({
            queryKey: ["profile", session.user.id],
          });
        }
      },
    });

  const { mutateAsync: updatePassword, isPending: updatePasswordPending } =
    useMutation({
      mutationFn: async (newPassword: string) => {
        const { error } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (error) throw error;
      },
      onSuccess: () => notifyUser("password_changed"),
    });

  // deconnexion de l'utilisateur
  const { mutate: logOut, isPending: logoutPending } = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    },
    onSuccess: () => {
      setSession(null);
      // Wipe the whole cache, not just ["profile"] — courses/videos/parcours/
      // users/lessons/categories aren't user-scoped keys and would otherwise
      // keep serving the previous account's data to whoever logs in next on
      // a shared device.
      queryClient.clear();
      router.replace("/login");
    },
  });

  // suppression définitive du compte (self-service) — réutilise l'edge
  // function "delete-user" déjà utilisée par l'admin pour supprimer un
  // autre utilisateur ; elle autorise désormais aussi un utilisateur à se
  // supprimer lui-même.
  const { mutateAsync: deleteAccount, isPending: deleteAccountPending } =
    useMutation({
      mutationFn: async () => {
        if (!session?.user?.id) throw new Error("Non connecté.");
        const { data, error } = await supabase.functions.invoke("delete-user", {
          body: { id: session.user.id },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
      },
      onSuccess: async () => {
        // The account no longer exists server-side; sign-out here is just
        // best-effort local cleanup of the cached session/tokens.
        await supabase.auth.signOut();
        setSession(null);
        queryClient.clear();
        router.replace("/login");
      },
    });

  return (
    <AuthContext.Provider
      value={{
        session,
        profile: profile ?? null,
        isAdmin,
        isProfessor,
        isStaff,
        isLoading,
        hasAcceptedCgu,
        login,
        loginPending,
        loginError: loginMutationError?.message ?? null,
        register,
        registerPending,
        registerError: registerMutationError?.message ?? null,
        verifyEmailOtp,
        verifyEmailOtpPending,
        resendEmailConfirmation,
        resendEmailConfirmationPending,
        requestPasswordReset,
        requestPasswordResetPending,
        requestPasswordResetError: requestPasswordResetMutationError?.message ?? null,
        requestPasswordResetSuccess,
        resetRequestPasswordReset,
        verifyPasswordResetOtp,
        verifyPasswordResetOtpPending,
        logOut,
        logoutPending,
        deleteAccount,
        deleteAccountPending,
        refreshProfile,
        completeOnboarding,
        completeOnboardingPending,
        updateProfile,
        updateProfilePending,
        acceptCgu,
        acceptCguPending,
        updateEmail,
        updateEmailPending,
        updatePassword,
        updatePasswordPending,
        uploadAvatar,
        uploadAvatarPending,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
