// @vitest-environment happy-dom
import { act, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Parcours, SaveParcoursInput } from "@/types";
import { chainsFor, db, renderProvider, resetDb, STORAGE_BASE } from "./supabaseMock";

vi.mock("@/utils/supabase", async () => (await import("./supabaseMock")).supabaseModule);
vi.mock("@/hooks/useAuth", async () => (await import("./supabaseMock")).useAuthModule);

// Imported after the mocks are registered
const { ParcoursContext, ParcoursProvider } = await import("@/contexts/parcoursContext");

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STORAGE = `${STORAGE_BASE}image/`;

function makeParcours(overrides: Partial<Parcours> = {}): Parcours {
  return {
    id: "p1",
    title: "Existing",
    description: null,
    cover_image_url: null,
    tag_type: "beginner",
    total_duration_seconds: 3600,
    published: true,
    created_at: "2026-01-01T00:00:00Z",
    category: null,
    instructor: null,
    ...overrides,
  };
}

function baseInput(overrides: Partial<SaveParcoursInput> = {}): SaveParcoursInput {
  return {
    coverImageUri: null,
    coverImageUrl: "",
    title: "  New parcours  ",
    description: "  ",
    categoryId: "",
    instructorId: "",
    tagType: "beginner",
    totalDurationSeconds: 5400,
    courseIds: [],
    published: false,
    ...overrides,
  };
}

async function renderParcours(initial: Parcours[] = []) {
  db.results["parcours.select"] = { data: initial, error: null };
  db.results["parcours_courses.select"] = { data: [], error: null };
  return renderProvider(ParcoursProvider, ParcoursContext);
}

/** Arguments of the single save_parcours RPC call. */
function saveRpcArgs() {
  const calls = chainsFor("save_parcours", "rpc");
  expect(calls).toHaveLength(1);
  return calls[0][0].args[0] as {
    p_id: string | null;
    p_payload: Record<string, unknown>;
    p_course_ids: string[];
  };
}

/** Saving must never write the parcours tables directly — only through the RPC. */
function expectNoDirectWrites() {
  for (const table of ["parcours", "parcours_courses"]) {
    for (const op of ["insert", "update", "delete"]) {
      expect(chainsFor(table, op)).toHaveLength(0);
    }
  }
}

beforeEach(resetDb);
afterEach(() => vi.unstubAllGlobals());

// ─── Add ──────────────────────────────────────────────────────────────────────

describe("saveParcours — add", () => {
  it("creates through save_parcours with a normalised payload and prepends it", async () => {
    const { result } = await renderParcours([makeParcours({ id: "old" })]);
    const created = makeParcours({ id: "new", title: "New parcours" });
    db.results["save_parcours.rpc"] = { data: created, error: null };

    let returned: Parcours | undefined;
    await act(async () => {
      returned = await result.current.saveParcours(baseInput({ courseIds: ["c3", "c1", "c2"] }));
    });

    expect(saveRpcArgs()).toEqual({
      p_id: null,
      p_payload: {
        title: "New parcours",
        description: null,
        category_id: null,
        instructor_id: null,
        tag_type: "beginner",
        cover_image_url: null,
        total_duration_seconds: 5400,
        published: false,
      },
      // order is preserved; the function stores it as order_index
      p_course_ids: ["c3", "c1", "c2"],
    });
    expectNoDirectWrites();
    expect(db.storage.upload).not.toHaveBeenCalled();
    expect(returned).toEqual(created);
    await waitFor(() =>
      expect(result.current.parcours.map((p) => p.id)).toEqual(["new", "old"]),
    );
  });

  it("asks for the category and instructor joins on the saved row", async () => {
    const { result } = await renderParcours();
    db.results["save_parcours.rpc"] = { data: makeParcours({ id: "new" }), error: null };

    await act(async () => {
      await result.current.saveParcours(baseInput());
    });

    const [chain] = chainsFor("save_parcours", "rpc");
    const select = chain.find((c) => c.op === "select");
    expect(select?.args[0]).toContain("category:categories(");
    expect(select?.args[0]).toContain("instructor:instructor(");
    expect(chain.at(-1)?.op).toBe("single");
  });

  it("uploads a picked cover to the image bucket and saves its public URL", async () => {
    const { result } = await renderParcours();
    db.results["save_parcours.rpc"] = { data: makeParcours({ id: "new" }), error: null };

    await act(async () => {
      await result.current.saveParcours(baseInput({ coverImageUri: "file:///cover.png" }));
    });

    expect(db.storage.upload).toHaveBeenCalledTimes(1);
    const [bucket, path, , options] = db.storage.upload.mock.calls[0];
    expect(bucket).toBe("image");
    expect(path).toMatch(/^private\/parcours\/[^/]+\.png$/);
    expect(options).toMatchObject({ contentType: "image/png" });
    expect(saveRpcArgs().p_payload).toMatchObject({ cover_image_url: `${STORAGE}${path}` });
    expect(db.storage.remove).not.toHaveBeenCalled();
  });

  it("rejects and leaves the list unchanged when the save fails", async () => {
    const { result } = await renderParcours([makeParcours({ id: "old" })]);
    db.results["save_parcours.rpc"] = { data: null, error: new Error("insert denied") };

    await act(async () => {
      await expect(
        result.current.saveParcours(baseInput({ courseIds: ["c1"] })),
      ).rejects.toThrow("insert denied");
    });
    expectNoDirectWrites();
    expect(result.current.parcours.map((p) => p.id)).toEqual(["old"]);
  });
});

// ─── Edit ─────────────────────────────────────────────────────────────────────

describe("saveParcours — edit", () => {
  it("updates through save_parcours with the edit id and replaces it in the list", async () => {
    const { result } = await renderParcours([
      makeParcours({ id: "p1" }),
      makeParcours({ id: "p2" }),
    ]);
    db.results["save_parcours.rpc"] = {
      data: makeParcours({ id: "p1", title: "Renamed", description: "Desc" }),
      error: null,
    };

    await act(async () => {
      await result.current.saveParcours(
        baseInput({
          editId: "p1",
          title: " Renamed ",
          description: " Desc ",
          courseIds: ["c2", "c1"],
        }),
      );
    });

    const args = saveRpcArgs();
    expect(args.p_id).toBe("p1");
    expect(args.p_payload).toMatchObject({ title: "Renamed", description: "Desc" });
    expect(args.p_course_ids).toEqual(["c2", "c1"]);
    expectNoDirectWrites();
    await waitFor(() =>
      expect(result.current.parcours.map((p) => [p.id, p.title])).toEqual([
        ["p1", "Renamed"],
        ["p2", "Existing"],
      ]),
    );
  });

  it("sends an empty course list when every course is unselected", async () => {
    const { result } = await renderParcours([makeParcours({ id: "p1" })]);
    db.results["save_parcours.rpc"] = { data: makeParcours({ id: "p1" }), error: null };

    await act(async () => {
      await result.current.saveParcours(baseInput({ editId: "p1", courseIds: [] }));
    });

    expect(saveRpcArgs().p_course_ids).toEqual([]);
  });

  it("rejects and keeps the old parcours when the save fails", async () => {
    const { result } = await renderParcours([makeParcours({ id: "p1" })]);
    db.results["save_parcours.rpc"] = { data: null, error: new Error("update denied") };

    await act(async () => {
      await expect(
        result.current.saveParcours(baseInput({ editId: "p1", courseIds: ["c1"] })),
      ).rejects.toThrow("update denied");
    });
    expectNoDirectWrites();
    expect(result.current.parcours[0].title).toBe("Existing");
  });
});

// ─── Delete ───────────────────────────────────────────────────────────────────

describe("deleteParcours", () => {
  it("deletes only the parcours row (links cascade) and its stored cover", async () => {
    const stored = makeParcours({
      id: "p1",
      cover_image_url: `${STORAGE}private/parcours/x.jpg`,
    });
    const { result } = await renderParcours([stored, makeParcours({ id: "p2" })]);

    await act(async () => {
      await result.current.deleteParcours("p1");
    });

    const [del] = chainsFor("parcours", "delete");
    expect(del[1]).toEqual({ op: "eq", args: ["id", "p1"] });
    // links are removed by ON DELETE CASCADE, not by a separate request
    expect(chainsFor("parcours_courses", "delete")).toHaveLength(0);
    expect(db.storage.remove).toHaveBeenCalledWith("image", ["private/parcours/x.jpg"]);
    await waitFor(() => expect(result.current.parcours.map((p) => p.id)).toEqual(["p2"]));
  });

  it("does not touch storage for an external cover URL", async () => {
    const external = makeParcours({
      id: "p1",
      cover_image_url: "https://img.example.com/p.jpg",
    });
    const { result } = await renderParcours([external]);

    await act(async () => {
      await result.current.deleteParcours("p1");
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.parcours).toEqual([]));
  });

  it("rejects, keeps the parcours and skips storage cleanup when the delete fails", async () => {
    const stored = makeParcours({
      id: "p1",
      cover_image_url: `${STORAGE}private/parcours/x.jpg`,
    });
    const { result } = await renderParcours([stored]);
    db.results["parcours.delete"] = { data: null, error: new Error("delete denied") };

    await act(async () => {
      await expect(result.current.deleteParcours("p1")).rejects.toThrow("delete denied");
    });

    expect(chainsFor("parcours_courses", "delete")).toHaveLength(0);
    expect(db.storage.remove).not.toHaveBeenCalled();
    expect(result.current.parcours.map((p) => p.id)).toEqual(["p1"]);
  });
});

// ─── Uploaded cover cleanup ───────────────────────────────────────────────────

describe("saveParcours — uploaded cover cleanup", () => {
  it("deletes the just-uploaded cover when creating fails", async () => {
    const { result } = await renderParcours();
    db.results["save_parcours.rpc"] = { data: null, error: new Error("insert denied") };

    await act(async () => {
      await expect(
        result.current.saveParcours(baseInput({ coverImageUri: "file:///cover.jpg" })),
      ).rejects.toThrow("insert denied");
    });

    const [, uploadedPath] = db.storage.upload.mock.calls[0];
    expect(db.storage.remove).toHaveBeenCalledWith("image", [uploadedPath]);
  });

  it("deletes the just-uploaded cover when editing fails, never the stored one", async () => {
    const stored = makeParcours({ id: "p1", cover_image_url: `${STORAGE}private/parcours/old.jpg` });
    const { result } = await renderParcours([stored]);
    db.results["save_parcours.rpc"] = { data: null, error: new Error("update denied") };

    await act(async () => {
      await expect(
        result.current.saveParcours(
          baseInput({ editId: "p1", coverImageUri: "file:///new.jpg" }),
        ),
      ).rejects.toThrow("update denied");
    });

    const [, uploadedPath] = db.storage.upload.mock.calls[0];
    expect(db.storage.remove).toHaveBeenCalledTimes(1);
    expect(db.storage.remove).toHaveBeenCalledWith("image", [uploadedPath]);
    expect(uploadedPath).not.toBe("private/parcours/old.jpg");
  });

  it("does not touch storage when the save fails without an upload", async () => {
    const { result } = await renderParcours();
    db.results["save_parcours.rpc"] = { data: null, error: new Error("insert denied") };

    await act(async () => {
      await expect(
        result.current.saveParcours(baseInput({ coverImageUrl: "https://img.example.com/p.jpg" })),
      ).rejects.toThrow("insert denied");
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
  });

  it("still reports the save error when the cleanup itself fails", async () => {
    const { result } = await renderParcours();
    db.results["save_parcours.rpc"] = { data: null, error: new Error("insert denied") };
    db.storage.remove.mockRejectedValueOnce(new Error("network down"));

    await act(async () => {
      await expect(
        result.current.saveParcours(baseInput({ coverImageUri: "file:///cover.jpg" })),
      ).rejects.toThrow("insert denied");
    });
  });
});

// ─── Replaced cover cleanup ───────────────────────────────────────────────────

describe("saveParcours — replaced cover cleanup", () => {
  const OLD = `${STORAGE}private/parcours/old.jpg`;

  it("deletes the old stored cover after a successful edit with a new cover", async () => {
    const { result } = await renderParcours([makeParcours({ id: "p1", cover_image_url: OLD })]);
    db.results["save_parcours.rpc"] = { data: makeParcours({ id: "p1" }), error: null };

    await act(async () => {
      await result.current.saveParcours(
        baseInput({ editId: "p1", coverImageUri: "file:///new.jpg" }),
      );
    });

    expect(db.storage.remove).toHaveBeenCalledTimes(1);
    expect(db.storage.remove).toHaveBeenCalledWith("image", ["private/parcours/old.jpg"]);
  });

  it("deletes the old stored cover when the cover is cleared", async () => {
    const { result } = await renderParcours([makeParcours({ id: "p1", cover_image_url: OLD })]);
    db.results["save_parcours.rpc"] = { data: makeParcours({ id: "p1" }), error: null };

    await act(async () => {
      await result.current.saveParcours(baseInput({ editId: "p1", coverImageUrl: "" }));
    });

    expect(db.storage.remove).toHaveBeenCalledWith("image", ["private/parcours/old.jpg"]);
  });

  it("keeps the stored cover when it is unchanged", async () => {
    const { result } = await renderParcours([makeParcours({ id: "p1", cover_image_url: OLD })]);
    db.results["save_parcours.rpc"] = { data: makeParcours({ id: "p1" }), error: null };

    await act(async () => {
      await result.current.saveParcours(baseInput({ editId: "p1", coverImageUrl: OLD }));
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
  });

  it("does not touch storage when the old cover was an external URL", async () => {
    const { result } = await renderParcours([
      makeParcours({ id: "p1", cover_image_url: "https://img.example.com/p.jpg" }),
    ]);
    db.results["save_parcours.rpc"] = { data: makeParcours({ id: "p1" }), error: null };

    await act(async () => {
      await result.current.saveParcours(
        baseInput({ editId: "p1", coverImageUri: "file:///new.jpg" }),
      );
    });

    expect(db.storage.remove).not.toHaveBeenCalled();
  });

  it("succeeds even if deleting the old cover fails", async () => {
    const { result } = await renderParcours([makeParcours({ id: "p1", cover_image_url: OLD })]);
    db.results["save_parcours.rpc"] = {
      data: makeParcours({ id: "p1", title: "Saved" }),
      error: null,
    };
    db.storage.remove.mockRejectedValueOnce(new Error("network down"));

    let returned: Parcours | undefined;
    await act(async () => {
      returned = await result.current.saveParcours(
        baseInput({ editId: "p1", coverImageUri: "file:///new.jpg" }),
      );
    });

    expect(returned?.title).toBe("Saved");
  });
});

describe("saveParcours — previous cover comes from the database", () => {
  it("deletes the cover the DB currently has, even if the list on screen is stale", async () => {
    const { result } = await renderParcours([
      makeParcours({ id: "p1", cover_image_url: `${STORAGE}private/parcours/a.jpg` }),
    ]);
    db.results["parcours.select"] = {
      data: [makeParcours({ id: "p1", cover_image_url: `${STORAGE}private/parcours/b.jpg` })],
      error: null,
    };
    db.results["save_parcours.rpc"] = { data: makeParcours({ id: "p1" }), error: null };

    await act(async () => {
      await result.current.saveParcours(
        baseInput({ editId: "p1", coverImageUri: "file:///new.jpg" }),
      );
    });

    expect(db.storage.remove).toHaveBeenCalledWith("image", ["private/parcours/b.jpg"]);
    const removed = db.storage.remove.mock.calls.flatMap((c) => c[1]);
    expect(removed).not.toContain("private/parcours/a.jpg");
  });

  it("does not read a previous cover when creating", async () => {
    const { result } = await renderParcours();
    db.results["save_parcours.rpc"] = { data: makeParcours({ id: "new" }), error: null };
    const selectsBefore = chainsFor("parcours", "select").length;

    await act(async () => {
      await result.current.saveParcours(baseInput());
    });

    expect(chainsFor("parcours", "select")).toHaveLength(selectsBefore);
  });
});
