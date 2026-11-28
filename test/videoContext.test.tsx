// @vitest-environment happy-dom
import { act, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SaveVideoInput, Video } from "@/types";
import { chainsFor, db, renderProvider, resetDb, STORAGE_BASE } from "./supabaseMock";

vi.mock("@/utils/supabase", async () => (await import("./supabaseMock")).supabaseModule);
vi.mock("@/hooks/useAuth", async () => (await import("./supabaseMock")).useAuthModule);

// Imported after the mocks are registered
const { VideoContext, VideoProvider } = await import("@/contexts/videoContext");

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STORAGE = `${STORAGE_BASE}videos/`;

function makeVideo(overrides: Partial<Video> = {}): Video {
  return {
    id: "v1",
    title: "Existing",
    subtitle: null,
    url: "https://example.com/a.mp4",
    image_url: null,
    tag_type: "beginner",
    duration_seconds: 60,
    published: true,
    category_id: null,
    category: null,
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  } as Video;
}

function baseInput(overrides: Partial<SaveVideoInput> = {}): SaveVideoInput {
  return {
    videoUri: null,
    videoUrl: "https://example.com/new.mp4",
    imageUri: null,
    imageUrl: "",
    title: "  New video  ",
    subtitle: "",
    categoryId: "",
    tagType: "beginner",
    durationSeconds: 90,
    published: false,
    ...overrides,
  };
}

async function renderVideos(initial: Video[] = []) {
  db.results["videos.select"] = { data: initial, error: null };
  return renderProvider(VideoProvider, VideoContext);
}

beforeEach(resetDb);
afterEach(() => vi.unstubAllGlobals());

// ─── Add ──────────────────────────────────────────────────────────────────────

describe("saveVideo — add", () => {
  it("inserts a normalised payload and prepends the new video", async () => {
    const existing = makeVideo({ id: "old" });
    const { result } = await renderVideos([existing]);
    const inserted = makeVideo({ id: "new", title: "New video" });
    db.results["videos.insert"] = { data: inserted, error: null };

    let returned: Video | null = null;
    await act(async () => {
      returned = await result.current.saveVideo(baseInput({ subtitle: "   " }));
    });

    const [insert] = chainsFor("videos", "insert");
    expect(insert[0].args[0]).toEqual({
      title: "New video",
      subtitle: null,
      category_id: null,
      tag_type: "beginner",
      url: "https://example.com/new.mp4",
      image_url: null,
      duration_seconds: 90,
      published: false,
    });
    expect(chainsFor("videos", "update")).toHaveLength(0);
    expect(db.storage.upload).not.toHaveBeenCalled();
    expect(returned).toEqual(inserted);
    await waitFor(() =>
      expect(result.current.videos.map((v) => v.id)).toEqual(["new", "old"]),
    );
  });

  it("uploads local video and thumbnail files and saves their public URLs", async () => {
    const { result } = await renderVideos();
    db.results["videos.insert"] = { data: makeVideo({ id: "new" }), error: null };

    await act(async () => {
      await result.current.saveVideo(
        baseInput({ videoUri: "file:///clip.mov", imageUri: "file:///thumb.png" }),
      );
    });

    expect(db.storage.upload).toHaveBeenCalledTimes(2);
    const [videoCall, imageCall] = db.storage.upload.mock.calls;
    expect(videoCall[0]).toBe("videos");
    expect(videoCall[1]).toMatch(/^private\/[^/]+\.mov$/);
    expect(videoCall[3]).toMatchObject({ contentType: "video/quicktime" });
    expect(imageCall[0]).toBe("videos");
    expect(imageCall[1]).toMatch(/^private\/thumbnails\/[^/]+\.png$/);
    expect(imageCall[3]).toMatchObject({ contentType: "image/png" });

    const payload = chainsFor("videos", "insert")[0][0].args[0] as Record<string, string>;
    expect(payload.url).toBe(`${STORAGE}${videoCall[1]}`);
    expect(payload.image_url).toBe(`${STORAGE}${imageCall[1]}`);
  });

  it("rejects and leaves the list unchanged when the insert fails", async () => {
    const existing = makeVideo({ id: "old" });
    const { result } = await renderVideos([existing]);
    db.results["videos.insert"] = { data: null, error: new Error("insert denied") };

    await act(async () => {
      await expect(result.current.saveVideo(baseInput())).rejects.toThrow("insert denied");
    });
    expect(result.current.videos.map((v) => v.id)).toEqual(["old"]);
  });
});

// ─── Edit ─────────────────────────────────────────────────────────────────────

describe("saveVideo — edit", () => {
  it("updates the row by id and refetches the list", async () => {
    const { result } = await renderVideos([makeVideo({ id: "v1" })]);
    db.results["videos.update"] = { data: null, error: null };
    db.results["videos.select"] = {
      data: [makeVideo({ id: "v1", title: "Renamed" })],
      error: null,
    };

    let returned: Video | null | undefined;
    await act(async () => {
      returned = await result.current.saveVideo(
        baseInput({ editId: "v1", title: " Renamed ", published: true }),
      );
    });

    expect(returned).toBeNull();
    expect(chainsFor("videos", "insert")).toHaveLength(0);
    const [update] = chainsFor("videos", "update");
    expect(update[0].args[0]).toMatchObject({ title: "Renamed", published: true });
    expect(update[1]).toEqual({ op: "eq", args: ["id", "v1"] });
    await waitFor(() => expect(result.current.videos[0].title).toBe("Renamed"));
  });

  it("rejects when the update fails", async () => {
    const { result } = await renderVideos([makeVideo({ id: "v1" })]);
    db.results["videos.update"] = { data: null, error: new Error("update denied") };

    await act(async () => {
      await expect(
        result.current.saveVideo(baseInput({ editId: "v1" })),
      ).rejects.toThrow("update denied");
    });
    expect(result.current.videos[0].title).toBe("Existing");
  });
});

// ─── Delete ───────────────────────────────────────────────────────────────────

describe("deleteVideo", () => {
  it("deletes the row, removes stored files and drops it from the list", async () => {
    const stored = makeVideo({
      id: "v1",
      url: `${STORAGE}private/x.mp4`,
      image_url: `${STORAGE}private/thumbnails/y.jpg`,
    });
    const { result } = await renderVideos([stored, makeVideo({ id: "v2" })]);
    db.results["videos.delete"] = { data: null, error: null };

    await act(async () => {
      await result.current.deleteVideo("v1");
    });

    const [del] = chainsFor("videos", "delete");
    expect(del[1]).toEqual({ op: "eq", args: ["id", "v1"] });
    expect(db.storage.remove).toHaveBeenCalledWith("videos", [
      "private/x.mp4",
      "private/thumbnails/y.jpg",
    ]);
    await waitFor(() => expect(result.current.videos.map((v) => v.id)).toEqual(["v2"]));
  });

  it("does not touch storage for external URLs", async () => {
    const external = makeVideo({
      id: "v1",
      url: "https://www.youtube.com/watch?v=abc",
      image_url: "https://img.example.com/t.jpg",
    });
    const { result } = await renderVideos([external]);
    db.results["videos.delete"] = { data: null, error: null };

    await act(async () => {
      await result.current.deleteVideo("v1");
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.videos).toEqual([]));
  });

  it("rejects, keeps the video and skips storage cleanup when the delete fails", async () => {
    const stored = makeVideo({ id: "v1", url: `${STORAGE}private/x.mp4` });
    const { result } = await renderVideos([stored]);
    db.results["videos.delete"] = { data: null, error: new Error("delete denied") };

    await act(async () => {
      await expect(result.current.deleteVideo("v1")).rejects.toThrow("delete denied");
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
    expect(result.current.videos.map((v) => v.id)).toEqual(["v1"]);
  });
});

// ─── Uploaded file cleanup ────────────────────────────────────────────────────

describe("saveVideo — uploaded file cleanup", () => {
  it("deletes both uploaded files when the insert fails", async () => {
    const { result } = await renderVideos();
    db.results["videos.insert"] = { data: null, error: new Error("insert denied") };

    await act(async () => {
      await expect(
        result.current.saveVideo(
          baseInput({ videoUri: "file:///clip.mp4", imageUri: "file:///thumb.jpg" }),
        ),
      ).rejects.toThrow("insert denied");
    });

    const paths = db.storage.upload.mock.calls.map((c) => c[1]);
    expect(paths).toHaveLength(2);
    expect(db.storage.remove).toHaveBeenCalledWith("videos", paths);
  });

  it("deletes the uploaded video when the thumbnail upload fails", async () => {
    const { result } = await renderVideos();
    db.storage.upload
      .mockImplementationOnce(async (_bucket: string, path: string) => ({ data: { path }, error: null }))
      .mockImplementationOnce(async () => ({ data: null, error: new Error("thumbnail upload failed") }));

    await act(async () => {
      await expect(
        result.current.saveVideo(
          baseInput({ videoUri: "file:///clip.mp4", imageUri: "file:///thumb.jpg" }),
        ),
      ).rejects.toThrow("thumbnail upload failed");
    });

    const [, videoPath] = db.storage.upload.mock.calls[0];
    expect(db.storage.remove).toHaveBeenCalledWith("videos", [videoPath]);
    expect(chainsFor("videos", "insert")).toHaveLength(0);
  });

  it("deletes the uploaded thumbnail when the update fails", async () => {
    const { result } = await renderVideos([makeVideo({ id: "v1" })]);
    db.results["videos.update"] = { data: null, error: new Error("update denied") };

    await act(async () => {
      await expect(
        result.current.saveVideo(baseInput({ editId: "v1", imageUri: "file:///thumb.jpg" })),
      ).rejects.toThrow("update denied");
    });

    const [, thumbPath] = db.storage.upload.mock.calls[0];
    expect(db.storage.remove).toHaveBeenCalledWith("videos", [thumbPath]);
  });

  it("does not touch storage when the save fails without an upload", async () => {
    const { result } = await renderVideos();
    db.results["videos.insert"] = { data: null, error: new Error("insert denied") };

    await act(async () => {
      await expect(result.current.saveVideo(baseInput())).rejects.toThrow("insert denied");
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
  });
});

// ─── Replaced file cleanup ────────────────────────────────────────────────────

describe("saveVideo — replaced file cleanup", () => {
  const OLD_VIDEO = `${STORAGE}private/old.mp4`;
  const OLD_THUMB = `${STORAGE}private/thumbnails/old.jpg`;

  it("deletes the old video and thumbnail after a successful edit replacing both", async () => {
    const { result } = await renderVideos([
      makeVideo({ id: "v1", url: OLD_VIDEO, image_url: OLD_THUMB }),
    ]);
    db.results["videos.update"] = { data: null, error: null };

    await act(async () => {
      await result.current.saveVideo(
        baseInput({ editId: "v1", videoUri: "file:///new.mp4", imageUri: "file:///new.jpg" }),
      );
    });

    expect(db.storage.remove).toHaveBeenCalledTimes(1);
    expect(db.storage.remove).toHaveBeenCalledWith("videos", [
      "private/old.mp4",
      "private/thumbnails/old.jpg",
    ]);
  });

  it("deletes only the thumbnail when the video file is kept", async () => {
    const { result } = await renderVideos([
      makeVideo({ id: "v1", url: OLD_VIDEO, image_url: OLD_THUMB }),
    ]);
    db.results["videos.update"] = { data: null, error: null };

    await act(async () => {
      await result.current.saveVideo(
        baseInput({ editId: "v1", videoUrl: OLD_VIDEO, imageUri: "file:///new.jpg" }),
      );
    });

    expect(db.storage.remove).toHaveBeenCalledWith("videos", ["private/thumbnails/old.jpg"]);
  });

  it("keeps stored files when nothing changes", async () => {
    const { result } = await renderVideos([
      makeVideo({ id: "v1", url: OLD_VIDEO, image_url: OLD_THUMB }),
    ]);
    db.results["videos.update"] = { data: null, error: null };

    await act(async () => {
      await result.current.saveVideo(
        baseInput({ editId: "v1", videoUrl: OLD_VIDEO, imageUrl: OLD_THUMB }),
      );
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
  });

  it("does not touch storage when the old files were external URLs", async () => {
    const { result } = await renderVideos([
      makeVideo({
        id: "v1",
        url: "https://www.youtube.com/watch?v=abc",
        image_url: "https://img.example.com/t.jpg",
      }),
    ]);
    db.results["videos.update"] = { data: null, error: null };

    await act(async () => {
      await result.current.saveVideo(
        baseInput({ editId: "v1", videoUri: "file:///new.mp4", imageUri: "file:///new.jpg" }),
      );
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
  });

  it("keeps the old files when the edit fails", async () => {
    const { result } = await renderVideos([
      makeVideo({ id: "v1", url: OLD_VIDEO, image_url: OLD_THUMB }),
    ]);
    db.results["videos.update"] = { data: null, error: new Error("update denied") };

    await act(async () => {
      await expect(
        result.current.saveVideo(baseInput({ editId: "v1", imageUri: "file:///new.jpg" })),
      ).rejects.toThrow("update denied");
    });

    const removed = db.storage.remove.mock.calls.flatMap((c) => c[1]);
    expect(removed).not.toContain("private/old.mp4");
    expect(removed).not.toContain("private/thumbnails/old.jpg");
  });
});

describe("saveVideo — previous files come from the database", () => {
  it("deletes the files the DB currently has, even if the list on screen is stale", async () => {
    const { result } = await renderVideos([
      makeVideo({ id: "v1", url: `${STORAGE}private/a.mp4`, image_url: `${STORAGE}private/thumbnails/a.jpg` }),
    ]);
    db.results["videos.select"] = {
      data: [
        makeVideo({ id: "v1", url: `${STORAGE}private/b.mp4`, image_url: `${STORAGE}private/thumbnails/b.jpg` }),
      ],
      error: null,
    };
    db.results["videos.update"] = { data: null, error: null };

    await act(async () => {
      await result.current.saveVideo(
        baseInput({ editId: "v1", videoUri: "file:///new.mp4", imageUri: "file:///new.jpg" }),
      );
    });

    expect(db.storage.remove).toHaveBeenCalledWith("videos", [
      "private/b.mp4",
      "private/thumbnails/b.jpg",
    ]);
  });
});
