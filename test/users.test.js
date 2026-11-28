import { createClient } from "@supabase/supabase-js";
import { describe, it, expect, beforeAll, afterAll } from "vitest";

let supabase;
let adminId;
let originalData;

describe("Utilisateurs", () => {
  beforeAll(async () => {
    supabase = createClient(
      process.env.EXPO_PUBLIC_SUPABASE_URL,
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    );

    const email = process.env.EXPO_PUBLIC_TEST_EMAIL;
    const password = process.env.EXPO_PUBLIC_TEST_PASSWORD;
    if (!email || !password)
      throw new Error(
        "Set EXPO_PUBLIC_TEST_EMAIL and EXPO_PUBLIC_TEST_PASSWORD in .env",
      );

    const { data: authData, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(`Auth failed: ${error.message}`);

    adminId = authData.user.id;

    // Save original values so we can restore them in afterAll
    const { data } = await supabase
      .from("users")
      .select("name, role, level")
      .eq("id", adminId)
      .single();
    originalData = data;
  });

  afterAll(async () => {
    // Restore the test user's original name (role/level are never changed)
    if (adminId && originalData) {
      await supabase.from("users").update({ name: originalData.name }).eq("id", adminId);
    }
    await supabase.auth.signOut();
  });

  it("updates name", async () => {
    const { error } = await supabase
      .from("users")
      .update({ name: "[TEST] nom modifié" })
      .eq("id", adminId);

    expect(error).toBeNull();

    const { data } = await supabase
      .from("users")
      .select("name")
      .eq("id", adminId)
      .single();

    expect(data.name).toBe("[TEST] nom modifié");
  });

  // The prevent_privileged_self_update trigger only lets an admin change role/level.
  // The test account is not an admin, so these changes must be refused and leave
  // the account untouched. (Never change the account's own role here: as an admin
  // it would demote itself and could not restore its role afterwards.)
  it("cannot change own role", async () => {
    const newRole = originalData.role === "professeur" ? "eleve" : "professeur";

    const { error } = await supabase
      .from("users")
      .update({ role: newRole })
      .eq("id", adminId);

    expect(error?.message).toBe("Only an admin can change role.");

    const { data } = await supabase
      .from("users")
      .select("role")
      .eq("id", adminId)
      .single();

    expect(data.role).toBe(originalData.role);
  });

  it("cannot change own level", async () => {
    const newLevel = originalData.level === "beginner" ? "intermediate" : "beginner";

    const { error } = await supabase
      .from("users")
      .update({ level: newLevel })
      .eq("id", adminId);

    expect(error?.message).toBe("Only an admin can change level.");

    const { data } = await supabase
      .from("users")
      .select("level")
      .eq("id", adminId)
      .single();

    expect(data.level).toBe(originalData.level);
  });
});
