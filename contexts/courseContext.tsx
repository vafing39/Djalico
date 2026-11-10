import { supabase } from "@/utils/supabase";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, PropsWithChildren } from "react";
import { useAuth } from "@/hooks/useAuth";
import type { Course, CoursePayload, SaveCourseInput } from "@/types";
import { guessImageFile } from "@/utils/fileTypes";

export type { Course, CoursePayload, SaveCourseInput };

type CourseContextType = {
  courses: Course[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
  saveCourse: (input: SaveCourseInput) => Promise<Course>;
  deleteCourse: (id: string) => Promise<string>;
  isSaving: boolean;
};

export const CourseContext = createContext<CourseContextType | undefined>(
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

export function CourseProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const { session } = useAuth();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["courses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("*, category:categories(id, title, emoji), instructor:instructor(id, name, avatar_url)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Course[];
    },
    enabled: !!session?.user?.id,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const cached = queryClient.getQueryData<Course[]>(["courses"]) ?? [];
      const course = cached.find((c) => c.id === id);

      const { error } = await supabase.from("courses").delete().eq("id", id);
      if (error) throw error;

      if (course?.image_url) {
        const path = extractStoragePath(course.image_url, "image");
        if (path) await supabase.storage.from("image").remove([path]);
      }

      return id;
    },
    onSuccess: (id) => {
      queryClient.setQueryData<Course[]>(["courses"], (old = []) =>
        old.filter((c) => c.id !== id),
      );
      // Parcours totals are recomputed by DB triggers
      queryClient.invalidateQueries({ queryKey: ["parcours"] });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (input: SaveCourseInput): Promise<Course> => {
      // Storage paths uploaded by this call, removed again if the save fails
      const uploadedPaths: string[] = [];
      try {
        let finalImageUrl: string | null = input.imageUrl.trim() || null;
        if (input.imageUri) {
          const { ext, contentType } = guessImageFile(input.imageUri);
          const path = `private/covers/${randomSuffix()}.${ext}`;
          finalImageUrl = await uploadToStorage(
            input.imageUri,
            "image",
            path,
            contentType,
          );
          uploadedPaths.push(path);
        }

        const payload: CoursePayload = {
          title: input.title.trim(),
          instructor_id: input.instructorId || null,
          category_id: input.categoryId || null,
          tag_type: input.tagType,
          image_url: finalImageUrl,
          total_duration_seconds: input.totalDurationSeconds,
          published: input.published,
        };

        if (input.editId) {
          // Read the current cover from the DB (the cached list may be stale)
          const { data: previous } = await supabase
            .from("courses")
            .select("image_url")
            .eq("id", input.editId)
            .maybeSingle();

          const { data: updated, error } = await supabase
            .from("courses")
            .update(payload)
            .eq("id", input.editId)
            .select("*, category:categories(id, title, emoji), instructor:instructor(id, name, avatar_url)")
            .single();
          if (error) throw error;

          // The saved row no longer uses its previous cover: delete it if it was one of our uploads
          const oldPath =
            previous?.image_url && previous.image_url !== finalImageUrl
              ? extractStoragePath(previous.image_url, "image")
              : null;
          if (oldPath) {
            await supabase.storage.from("image").remove([oldPath]).catch(() => {});
          }
          return updated as Course;
        } else {
          const { data: inserted, error } = await supabase
            .from("courses")
            .insert(payload)
            .select("*, category:categories(id, title, emoji), instructor:instructor(id, name, avatar_url)")
            .single();
          if (error) throw error;
          return inserted as Course;
        }
      } catch (err) {
        if (uploadedPaths.length > 0) {
          // best effort — never let the cleanup hide the original error
          await supabase.storage.from("image").remove(uploadedPaths).catch(() => {});
        }
        throw err;
      }
    },
    onSuccess: (result) => {
      queryClient.setQueryData<Course[]>(["courses"], (old = []) => {
        const exists = old.some((c) => c.id === result.id);
        if (exists) return old.map((c) => (c.id === result.id ? result : c));
        return [result, ...old];
      });
    },
  });

  return (
    <CourseContext.Provider
      value={{
        courses: data ?? [],
        isLoading,
        error: error as Error | null,
        refetch,
        saveCourse: saveMutation.mutateAsync,
        deleteCourse: deleteMutation.mutateAsync,
        isSaving: saveMutation.isPending,
      }}
    >
      {children}
    </CourseContext.Provider>
  );
}
