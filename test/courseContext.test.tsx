// @vitest-environment happy-dom
import { act, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Course, SaveCourseInput } from "@/types";
import { chainsFor, db, renderProvider, resetDb, STORAGE_BASE } from "./supabaseMock";

vi.mock("@/utils/supabase", async () => (await import("./supabaseMock")).supabaseModule);
vi.mock("@/hooks/useAuth", async () => (await import("./supabaseMock")).useAuthModule);

// Imported after the mocks are registered
const { CourseContext, CourseProvider } = await import("@/contexts/courseContext");

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STORAGE = `${STORAGE_BASE}image/`;

function makeCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: "c1",
    title: "Existing",
    instructor: null,
    tag_type: "beginner",
    image_url: null,
    total_duration_seconds: 600,
    published: true,
    created_at: "2026-01-01T00:00:00Z",
    category: null,
    ...overrides,
  } as Course;
}

function baseInput(overrides: Partial<SaveCourseInput> = {}): SaveCourseInput {
  return {
    imageUri: null,
    imageUrl: "",
    title: "  New course  ",
    instructorId: "",
    categoryId: "",
    tagType: "beginner",
    totalDurationSeconds: 1200,
    published: false,
    ...overrides,
  };
}

async function renderCourses(initial: Course[] = []) {
  db.results["courses.select"] = { data: initial, error: null };
  return renderProvider(CourseProvider, CourseContext);
}

beforeEach(resetDb);
afterEach(() => vi.unstubAllGlobals());

// ─── Add ──────────────────────────────────────────────────────────────────────

describe("saveCourse — add", () => {
  it("inserts a normalised payload and prepends the new course", async () => {
    const { result } = await renderCourses([makeCourse({ id: "old" })]);
    const inserted = makeCourse({ id: "new", title: "New course" });
    db.results["courses.insert"] = { data: inserted, error: null };

    let returned: Course | undefined;
    await act(async () => {
      returned = await result.current.saveCourse(baseInput());
    });

    const [insert] = chainsFor("courses", "insert");
    expect(insert[0].args[0]).toEqual({
      title: "New course",
      instructor_id: null,
      category_id: null,
      tag_type: "beginner",
      image_url: null,
      total_duration_seconds: 1200,
      published: false,
    });
    expect(chainsFor("courses", "update")).toHaveLength(0);
    expect(db.storage.upload).not.toHaveBeenCalled();
    expect(returned).toEqual(inserted);
    await waitFor(() =>
      expect(result.current.courses.map((c) => c.id)).toEqual(["new", "old"]),
    );
  });

  it("keeps a pasted cover URL and uploads a picked cover to the image bucket", async () => {
    const { result } = await renderCourses();
    db.results["courses.insert"] = { data: makeCourse({ id: "new" }), error: null };

    await act(async () => {
      await result.current.saveCourse(
        baseInput({ imageUrl: " https://img.example.com/c.jpg " }),
      );
    });
    expect(db.storage.upload).not.toHaveBeenCalled();
    expect(chainsFor("courses", "insert")[0][0].args[0]).toMatchObject({
      image_url: "https://img.example.com/c.jpg",
    });

    await act(async () => {
      await result.current.saveCourse(baseInput({ imageUri: "file:///cover.webp" }));
    });
    expect(db.storage.upload).toHaveBeenCalledTimes(1);
    const [bucket, path, , options] = db.storage.upload.mock.calls[0];
    expect(bucket).toBe("image");
    expect(path).toMatch(/^private\/covers\/[^/]+\.webp$/);
    expect(options).toMatchObject({ contentType: "image/webp" });
    expect(chainsFor("courses", "insert")[1][0].args[0]).toMatchObject({
      image_url: `${STORAGE}${path}`,
    });
  });

  it("rejects and leaves the list unchanged when the insert fails", async () => {
    const { result } = await renderCourses([makeCourse({ id: "old" })]);
    db.results["courses.insert"] = { data: null, error: new Error("insert denied") };

    await act(async () => {
      await expect(result.current.saveCourse(baseInput())).rejects.toThrow("insert denied");
    });
    expect(result.current.courses.map((c) => c.id)).toEqual(["old"]);
  });
});

// ─── Edit ─────────────────────────────────────────────────────────────────────

describe("saveCourse — edit", () => {
  it("updates the row by id and replaces it in place in the list", async () => {
    const { result } = await renderCourses([
      makeCourse({ id: "c1" }),
      makeCourse({ id: "c2" }),
    ]);
    const updated = makeCourse({ id: "c1", title: "Renamed", published: false });
    db.results["courses.update"] = { data: updated, error: null };

    await act(async () => {
      await result.current.saveCourse(
        baseInput({ editId: "c1", title: " Renamed ", instructorId: "i1" }),
      );
    });

    expect(chainsFor("courses", "insert")).toHaveLength(0);
    const [update] = chainsFor("courses", "update");
    expect(update[0].args[0]).toMatchObject({ title: "Renamed", instructor_id: "i1" });
    expect(update[1]).toEqual({ op: "eq", args: ["id", "c1"] });
    await waitFor(() =>
      expect(result.current.courses.map((c) => [c.id, c.title])).toEqual([
        ["c1", "Renamed"],
        ["c2", "Existing"],
      ]),
    );
  });

  it("rejects and keeps the old course when the update fails", async () => {
    const { result } = await renderCourses([makeCourse({ id: "c1" })]);
    db.results["courses.update"] = { data: null, error: new Error("update denied") };

    await act(async () => {
      await expect(
        result.current.saveCourse(baseInput({ editId: "c1" })),
      ).rejects.toThrow("update denied");
    });
    expect(result.current.courses[0].title).toBe("Existing");
  });
});

// ─── Delete ───────────────────────────────────────────────────────────────────

describe("deleteCourse", () => {
  it("deletes the row, removes its stored cover and drops it from the list", async () => {
    const stored = makeCourse({ id: "c1", image_url: `${STORAGE}private/covers/x.jpg` });
    const { result } = await renderCourses([stored, makeCourse({ id: "c2" })]);
    db.results["courses.delete"] = { data: null, error: null };

    await act(async () => {
      await result.current.deleteCourse("c1");
    });

    const [del] = chainsFor("courses", "delete");
    expect(del[1]).toEqual({ op: "eq", args: ["id", "c1"] });
    expect(db.storage.remove).toHaveBeenCalledWith("image", ["private/covers/x.jpg"]);
    await waitFor(() => expect(result.current.courses.map((c) => c.id)).toEqual(["c2"]));
  });

  it("does not touch storage for an external cover URL", async () => {
    const external = makeCourse({ id: "c1", image_url: "https://img.example.com/c.jpg" });
    const { result } = await renderCourses([external]);
    db.results["courses.delete"] = { data: null, error: null };

    await act(async () => {
      await result.current.deleteCourse("c1");
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.courses).toEqual([]));
  });

  it("rejects, keeps the course and skips storage cleanup when the delete fails", async () => {
    const stored = makeCourse({ id: "c1", image_url: `${STORAGE}private/covers/x.jpg` });
    const { result } = await renderCourses([stored]);
    db.results["courses.delete"] = { data: null, error: new Error("delete denied") };

    await act(async () => {
      await expect(result.current.deleteCourse("c1")).rejects.toThrow("delete denied");
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
    expect(result.current.courses.map((c) => c.id)).toEqual(["c1"]);
  });
});

// ─── Uploaded cover cleanup ───────────────────────────────────────────────────

describe("saveCourse — uploaded cover cleanup", () => {
  it("deletes the just-uploaded cover when the insert fails", async () => {
    const { result } = await renderCourses();
    db.results["courses.insert"] = { data: null, error: new Error("insert denied") };

    await act(async () => {
      await expect(
        result.current.saveCourse(baseInput({ imageUri: "file:///cover.jpg" })),
      ).rejects.toThrow("insert denied");
    });

    const [, uploadedPath] = db.storage.upload.mock.calls[0];
    expect(db.storage.remove).toHaveBeenCalledWith("image", [uploadedPath]);
  });

  it("deletes the just-uploaded cover when the update fails", async () => {
    const stored = makeCourse({ id: "c1", image_url: `${STORAGE}private/covers/old.jpg` });
    const { result } = await renderCourses([stored]);
    db.results["courses.update"] = { data: null, error: new Error("update denied") };

    await act(async () => {
      await expect(
        result.current.saveCourse(baseInput({ editId: "c1", imageUri: "file:///new.jpg" })),
      ).rejects.toThrow("update denied");
    });

    const [, uploadedPath] = db.storage.upload.mock.calls[0];
    expect(db.storage.remove).toHaveBeenCalledTimes(1);
    expect(db.storage.remove).toHaveBeenCalledWith("image", [uploadedPath]);
  });

  it("does not touch storage when the save fails without an upload", async () => {
    const { result } = await renderCourses();
    db.results["courses.insert"] = { data: null, error: new Error("insert denied") };

    await act(async () => {
      await expect(result.current.saveCourse(baseInput())).rejects.toThrow("insert denied");
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
  });
});

// ─── Replaced cover cleanup ───────────────────────────────────────────────────

describe("saveCourse — replaced cover cleanup", () => {
  const OLD = `${STORAGE}private/covers/old.jpg`;

  it("deletes the old stored cover after a successful edit with a new cover", async () => {
    const { result } = await renderCourses([makeCourse({ id: "c1", image_url: OLD })]);
    db.results["courses.update"] = { data: makeCourse({ id: "c1" }), error: null };

    await act(async () => {
      await result.current.saveCourse(baseInput({ editId: "c1", imageUri: "file:///new.jpg" }));
    });

    expect(db.storage.remove).toHaveBeenCalledTimes(1);
    expect(db.storage.remove).toHaveBeenCalledWith("image", ["private/covers/old.jpg"]);
  });

  it("deletes the old stored cover when it is replaced by a pasted URL", async () => {
    const { result } = await renderCourses([makeCourse({ id: "c1", image_url: OLD })]);
    db.results["courses.update"] = { data: makeCourse({ id: "c1" }), error: null };

    await act(async () => {
      await result.current.saveCourse(
        baseInput({ editId: "c1", imageUrl: "https://img.example.com/c.jpg" }),
      );
    });

    expect(db.storage.remove).toHaveBeenCalledWith("image", ["private/covers/old.jpg"]);
  });

  it("keeps the stored cover when it is unchanged", async () => {
    const { result } = await renderCourses([makeCourse({ id: "c1", image_url: OLD })]);
    db.results["courses.update"] = { data: makeCourse({ id: "c1" }), error: null };

    await act(async () => {
      await result.current.saveCourse(baseInput({ editId: "c1", imageUrl: OLD }));
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
  });

  it("keeps the old cover when the edit fails", async () => {
    const { result } = await renderCourses([makeCourse({ id: "c1", image_url: OLD })]);
    db.results["courses.update"] = { data: null, error: new Error("update denied") };

    await act(async () => {
      await expect(
        result.current.saveCourse(baseInput({ editId: "c1", imageUri: "file:///new.jpg" })),
      ).rejects.toThrow("update denied");
    });

    // only the just-uploaded file is cleaned up, never the old one
    const removed = db.storage.remove.mock.calls.flatMap((c) => c[1]);
    expect(removed).not.toContain("private/covers/old.jpg");
  });
});

describe("saveCourse — previous cover comes from the database", () => {
  it("deletes the cover the DB currently has, even if the list on screen is stale", async () => {
    const { result } = await renderCourses([
      makeCourse({ id: "c1", image_url: `${STORAGE}private/covers/a.jpg` }),
    ]);
    // edited elsewhere since the list loaded: the DB now points at b.jpg
    db.results["courses.select"] = {
      data: [makeCourse({ id: "c1", image_url: `${STORAGE}private/covers/b.jpg` })],
      error: null,
    };
    db.results["courses.update"] = { data: makeCourse({ id: "c1" }), error: null };

    await act(async () => {
      await result.current.saveCourse(baseInput({ editId: "c1", imageUri: "file:///new.jpg" }));
    });

    expect(db.storage.remove).toHaveBeenCalledWith("image", ["private/covers/b.jpg"]);
    const removed = db.storage.remove.mock.calls.flatMap((c) => c[1]);
    expect(removed).not.toContain("private/covers/a.jpg");
  });
});
