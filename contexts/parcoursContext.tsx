import { supabase } from "@/utils/supabase";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, PropsWithChildren } from "react";
import { useAuth } from "@/hooks/useAuth";
import type { Parcours, ParcoursPayload, SaveParcoursInput } from "@/types";
import { guessImageFile } from "@/utils/fileTypes";

export type { Parcours, ParcoursPayload, SaveParcoursInput };

export type ParcoursCourseLink = {
  parcours_id: string;
  course_id: string;
  order_index: number;
};

type ParcoursContextType = {
  parcours: Parcours[];
  parcoursCourses: ParcoursCourseLink[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
  saveParcours: (input: SaveParcoursInput) => Promise<Parcours>;
  deleteParcours: (id: string) => Promise<string>;
  isSaving: boolean;
};

export const ParcoursContext = createContext<ParcoursContextType | undefined>(
  undefined,
);

async function uploadToStorage(
  uri: string,
  bucket: string,
  path: string,
  contentType: string,
): Promise<string> {
  const response = await fetch(uri);
  const arrayBuffer = await response.arrayBuffer();
  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(path, arrayBuffer, { contentType, upsert: true });
  if (error) throw error;
  const {
    data: { publicUrl },
  } = supabase.storage.from(bucket).getPublicUrl(data.path);
  return publicUrl;
}

function randomSuffix() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function extractStoragePath(url: string, bucket: string): string | null {
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return url.slice(idx + marker.length);
}

export function ParcoursProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const { session } = useAuth();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["parcours"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("parcours")
        .select(
          "*, category:categories(id, title, emoji), instructor:instructor(id, name, avatar_url)",
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Parcours[];
    },
    enabled: !!session?.user?.id,
  });

  const { data: parcoursCourses = [] } = useQuery<ParcoursCourseLink[]>({
    queryKey: ["parcours_courses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("parcours_courses")
        .select("parcours_id, course_id, order_index")
        .order("order_index");
      if (error) throw error;
      return data as ParcoursCourseLink[];
    },
    enabled: !!session?.user?.id,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const cached = queryClient.getQueryData<Parcours[]>(["parcours"]) ?? [];
      const p = cached.find((p) => p.id === id);

      // parcours_courses rows are removed by ON DELETE CASCADE in the same statement
      const { error } = await supabase.from("parcours").delete().eq("id", id);
      if (error) throw error;

      if (p?.cover_image_url) {
        const path = extractStoragePath(p.cover_image_url, "image");
        if (path) await supabase.storage.from("image").remove([path]);
      }

      return id;
    },
    onSuccess: (id) => {
      queryClient.setQueryData<Parcours[]>(["parcours"], (old = []) =>
        old.filter((p) => p.id !== id),
      );
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (input: SaveParcoursInput): Promise<Parcours> => {
      // Storage paths uploaded by this call, removed again if the save fails
      const uploadedPaths: string[] = [];
      try {
        let finalImageUrl: string | null = input.coverImageUrl.trim() || null;
        if (input.coverImageUri) {
          const { ext, contentType } = guessImageFile(input.coverImageUri);
          const path = `private/parcours/${randomSuffix()}.${ext}`;
          finalImageUrl = await uploadToStorage(
            input.coverImageUri,
            "image",
            path,
            contentType,
          );
          uploadedPaths.push(path);
        }

        const payload: ParcoursPayload = {
          title: input.title.trim(),
          description: input.description.trim() || null,
          category_id: input.categoryId || null,
          instructor_id: input.instructorId || null,
          tag_type: input.tagType,
          cover_image_url: finalImageUrl,
          total_duration_seconds: input.totalDurationSeconds,
          published: input.published,
        };

        // Read the current cover from the DB (the cached list may be stale)
        const { data: previous } = input.editId
          ? await supabase
              .from("parcours")
              .select("cover_image_url")
              .eq("id", input.editId)
              .maybeSingle()
          : { data: null };

        // save_parcours writes the row and its ordered course links in one transaction
        const { data: saved, error } = await supabase
          .rpc("save_parcours", {
            p_id: input.editId || null,
            p_payload: payload,
            p_course_ids: input.courseIds,
          })
          .select(
            "*, category:categories(id, title, emoji), instructor:instructor(id, name, avatar_url)",
          )
          .single();
        if (error) throw error;

        // The saved row no longer uses its previous cover: delete it if it was one of our uploads
        const oldPath =
          previous?.cover_image_url && previous.cover_image_url !== finalImageUrl
            ? extractStoragePath(previous.cover_image_url, "image")
            : null;
        if (oldPath) {
          await supabase.storage.from("image").remove([oldPath]).catch(() => {});
        }
        return saved as Parcours;
      } catch (err) {
        if (uploadedPaths.length > 0) {
          // best effort — never let the cleanup hide the original error
          await supabase.storage.from("image").remove(uploadedPaths).catch(() => {});
        }
        throw err;
      }
    },
    onSuccess: (result) => {
      queryClient.setQueryData<Parcours[]>(["parcours"], (old = []) => {
        const exists = old.some((p) => p.id === result.id);
        if (exists) return old.map((p) => (p.id === result.id ? result : p));
        return [result, ...old];
      });
    },
  });

  return (
    <ParcoursContext.Provider
      value={{
        parcours: data ?? [],
        parcoursCourses,
        isLoading,
        error: error as Error | null,
        refetch,
        saveParcours: saveMutation.mutateAsync,
        deleteParcours: deleteMutation.mutateAsync,
        isSaving: saveMutation.isPending,
      }}
    >
      {children}
    </ParcoursContext.Provider>
  );
}
