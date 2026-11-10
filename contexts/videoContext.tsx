import { supabase } from "@/utils/supabase";
import {
  UseMutateAsyncFunction,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { createContext, PropsWithChildren } from "react";
import { useAuth } from "@/hooks/useAuth";
import type { Video, VideoPayload, SaveVideoInput } from "@/types";
import { guessImageFile, guessVideoFile } from "@/utils/fileTypes";

export type { Video, VideoPayload, SaveVideoInput };

export type VideoProgressEntry = { pct: number; time: number; updatedAt: string };
export type VideoProgressStore = Record<string, VideoProgressEntry>;

type VideoContextType = {
  videos: Video[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
  addVideo: (payload: VideoPayload) => Promise<Video>;
  updateVideo: (id: string, payload: Partial<VideoPayload>) => Promise<void>;
  deleteVideo: UseMutateAsyncFunction<string, Error, string, unknown>;
  saveVideo: UseMutateAsyncFunction<
    Video | null,
    Error,
    SaveVideoInput,
    unknown
  >;
  isSaving: boolean;
  videoProgress: VideoProgressStore;
  progressLoading: boolean;
  saveProgress: (videoId: string, pct: number, time: number) => void;
};

export const VideoContext = createContext<VideoContextType | undefined>(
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

export function VideoProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const userId = session?.user?.id;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["videos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("videos")
        .select("*, category:categories(id, title, emoji)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Video[];
    },
    enabled: !!session?.user?.id,
  });

  const refetchVideos = async () => {
    await queryClient.refetchQueries({ queryKey: ["videos"] });
  };

  // Lesson snapshots and course/parcours totals derive from video durations (DB triggers)
  const invalidateDurationDependents = () => {
    queryClient.invalidateQueries({ queryKey: ["lessons"] });
    queryClient.invalidateQueries({ queryKey: ["courses"] });
    queryClient.invalidateQueries({ queryKey: ["parcours"] });
  };

  // ── Video progress ──────────────────────────────────────────────────────────

  const { data: videoProgress = {}, isLoading: progressLoading } =
    useQuery<VideoProgressStore>({
      queryKey: ["video-progress", userId],
      queryFn: async () => {
        const { data, error } = await supabase
          .from("user_video_progress")
          .select("video_id, progress, playback_time, last_watched_at")
          .eq("user_id", userId!);
        if (error) throw error;
        const store: VideoProgressStore = {};
        for (const row of data ?? []) {
          store[row.video_id] = {
            pct: row.progress,
            time: row.playback_time ?? 0,
            updatedAt: row.last_watched_at ?? new Date().toISOString(),
          };
        }
        return store;
      },
      enabled: !!userId,
    });

  const progressMutation = useMutation({
    mutationFn: async ({
      videoId,
      pct,
      time,
    }: {
      videoId: string;
      pct: number;
      time: number;
    }) => {
      if (!userId) throw new Error("Non connecté.");
      const { error } = await supabase.from("user_video_progress").upsert(
        {
          user_id: userId,
          video_id: videoId,
          progress: pct,
          playback_time: time,
          last_watched_at: new Date().toISOString(),
        },
        { onConflict: "user_id,video_id" },
      );
      if (error) throw error;
    },
    onMutate: ({ videoId, pct, time }) => {
      if (!userId) return;
      queryClient.setQueryData<VideoProgressStore>(
        ["video-progress", userId],
        (prev) => ({
          ...prev,
          [videoId]: { pct, time, updatedAt: new Date().toISOString() },
        }),
      );
    },
  });

  const addMutation = useMutation({
    mutationFn: async (payload: VideoPayload) => {
      const { data, error } = await supabase
        .from("videos")
        .insert(payload)
        .select("*, category:categories(id, title, emoji)")
        .single();
      if (error) throw error;
      return data as Video;
    },
    onSuccess: refetchVideos,
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: Partial<VideoPayload>;
    }) => {
      const { error } = await supabase
        .from("videos")
        .update(payload)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: refetchVideos,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const cached = queryClient.getQueryData<Video[]>(["videos"]) ?? [];
      const video = cached.find((v) => v.id === id);

      const { error } = await supabase.from("videos").delete().eq("id", id);
      if (error) throw error;

      const storagePaths: string[] = [];
      if (video?.url) {
        const p = extractStoragePath(video.url, "videos");
        if (p) storagePaths.push(p);
      }
      if (video?.image_url) {
        const p = extractStoragePath(video.image_url, "videos");
        if (p) storagePaths.push(p);
      }
      if (storagePaths.length > 0) {
        await supabase.storage.from("videos").remove(storagePaths);
      }

      return id;
    },
    onSuccess: (id) => {
      queryClient.setQueryData<Video[]>(["videos"], (old = []) =>
        old.filter((v) => v.id !== id),
      );
      invalidateDurationDependents();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (input: SaveVideoInput): Promise<Video | null> => {
      // Storage paths uploaded by this call, removed again if the save fails
      // (including a thumbnail upload failing after the video was uploaded)
      const uploadedPaths: string[] = [];
      try {
        let finalVideoUrl = input.videoUrl.trim();
        if (input.videoUri) {
          const { ext, contentType } = guessVideoFile(input.videoUri);
          const path = `private/${randomSuffix()}.${ext}`;
          finalVideoUrl = await uploadToStorage(
            input.videoUri,
            "videos",
            path,
            contentType,
          );
          uploadedPaths.push(path);
        }

        let finalImageUrl: string | null = input.imageUrl.trim() || null;
        if (input.imageUri) {
          const { ext, contentType } = guessImageFile(input.imageUri);
          const path = `private/thumbnails/${randomSuffix()}.${ext}`;
          finalImageUrl = await uploadToStorage(
            input.imageUri,
            "videos",
            path,
            contentType,
          );
          uploadedPaths.push(path);
        }

        const payload: VideoPayload = {
          title: input.title.trim(),
          subtitle: input.subtitle.trim() || null,
          category_id: input.categoryId || null,
          tag_type: input.tagType,
          url: finalVideoUrl,
          image_url: finalImageUrl,
          duration_seconds: input.durationSeconds,
          published: input.published,
        };

        if (input.editId) {
          // Read the current files from the DB (the cached list may be stale)
          const { data: previous } = await supabase
            .from("videos")
            .select("url, image_url")
            .eq("id", input.editId)
            .maybeSingle();

          const { error } = await supabase
            .from("videos")
            .update(payload)
            .eq("id", input.editId);
          if (error) throw error;

          // Delete previous video/thumbnail files the saved row no longer uses, if they were our uploads
          const oldPaths: string[] = [];
          for (const [oldUrl, newUrl] of [
            [previous?.url, finalVideoUrl],
            [previous?.image_url, finalImageUrl],
          ]) {
            if (!oldUrl || oldUrl === newUrl) continue;
            const p = extractStoragePath(oldUrl, "videos");
            if (p) oldPaths.push(p);
          }
          if (oldPaths.length > 0) {
            await supabase.storage.from("videos").remove(oldPaths).catch(() => {});
          }
          return null;
        } else {
          const { data: inserted, error } = await supabase
            .from("videos")
            .insert(payload)
            .select("*, category:categories(id, title, emoji)")
            .single();
          if (error) throw error;
          return inserted as Video;
        }
      } catch (err) {
        if (uploadedPaths.length > 0) {
          // best effort — never let the cleanup hide the original error
          await supabase.storage.from("videos").remove(uploadedPaths).catch(() => {});
        }
        throw err;
      }
    },
    onSuccess: (result) => {
      if (result) {
        // Insert: prepend to cache instantly, no refetch needed
        queryClient.setQueryData<Video[]>(["videos"], (old = []) => [
          result,
          ...old,
        ]);
      } else {
        // Edit: refetch to get updated data
        queryClient.refetchQueries({ queryKey: ["videos"] });
        // A duration change cascades to lessons/courses/parcours via DB triggers
        invalidateDurationDependents();
      }
    },
  });

  return (
    <VideoContext.Provider
      value={{
        videos: data ?? [],
        isLoading,
        error: error as Error | null,
        refetch,
        addVideo: addMutation.mutateAsync,
        updateVideo: (id, payload) =>
          updateMutation.mutateAsync({ id, payload }),
        deleteVideo: deleteMutation.mutateAsync,
        saveVideo: saveMutation.mutateAsync,
        isSaving: saveMutation.isPending,
        videoProgress,
        progressLoading,
        saveProgress: (videoId, pct, time) =>
          progressMutation.mutate({ videoId, pct, time }),
      }}
    >
      {children}
    </VideoContext.Provider>
  );
}
