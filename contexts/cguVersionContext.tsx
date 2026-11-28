import { supabase } from "@/utils/supabase";
import { useQuery } from "@tanstack/react-query";
import { createContext } from "react";
import type { PropsWithChildren } from "react";
import type { LegalDoc } from "@/constants/legalContent";

type CguOnlineContent = Record<"fr" | "en", LegalDoc>;

type CguVersionContextType = {
  id: string | null;
  version: string | null;
  // Per-version CGU text stored directly in the DB, when provided — falls
  // back to the bundled constants/legalContent.ts text when null (see
  // app/legal.tsx). Lets a version be bumped either by deploying new local
  // copy, or by writing fresh content straight into this row, no deploy.
  content: CguOnlineContent | null;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
};

export const CguVersionContext = createContext<CguVersionContextType | undefined>(
  undefined,
);

export function CguVersionProvider({ children }: PropsWithChildren) {
  // Not gated on a session — the register screen needs the current CGU
  // version before the user is authenticated, and "cgu_versions: read all"
  // allows anon reads for exactly that reason.
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["cgu-version"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cgu_versions")
        .select("id, version, content")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return {
        id: data?.id ?? null,
        version: data?.version ?? null,
        content: (data?.content as CguOnlineContent | null) ?? null,
      };
    },
  });

  return (
    <CguVersionContext.Provider
      value={{
        id: data?.id ?? null,
        version: data?.version ?? null,
        content: data?.content ?? null,
        isLoading,
        error: error as Error | null,
        refetch,
      }}
    >
      {children}
    </CguVersionContext.Provider>
  );
}
