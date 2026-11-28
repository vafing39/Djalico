import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// Deletes content files (image/videos buckets, private/ folders) that no row
// references and that are older than 24h. See public.unused_storage_objects().
//
// POST { dryRun?: boolean }  — dryRun defaults to true (list only).
// Callers: the weekly pg_cron job (x-cleanup-secret header, checked against
// Vault via public.check_cleanup_secret) or an admin user (Bearer JWT).
// Deployed with verify_jwt = false because it authenticates callers itself.

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const adminClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  // ── Authorise: cron secret or admin user ────────────────────────────────────
  const cronSecret = req.headers.get("x-cleanup-secret");
  const authHeader = req.headers.get("Authorization");

  if (cronSecret) {
    const { data: ok, error } = await adminClient.rpc("check_cleanup_secret", {
      p: cronSecret,
    });
    if (error) return json({ error: error.message }, 500);
    if (!ok) return new Response("Forbidden", { status: 403 });
  } else if (authHeader) {
    const { data: { user }, error: authError } = await adminClient.auth.getUser(
      authHeader.replace("Bearer ", ""),
    );
    if (authError || !user) {
      return new Response("Unauthorized", { status: 401 });
    }
    const { data: callerProfile } = await adminClient
      .from("users")
      .select("role")
      .eq("id", user.id)
      .single();
    if (callerProfile?.role !== "admin") {
      return new Response("Forbidden", { status: 403 });
    }
  } else {
    return new Response("Unauthorized", { status: 401 });
  }

  let dryRun = true;
  try {
    const body = await req.json();
    if (body?.dryRun === false) dryRun = false;
  } catch {
    // no/invalid body → dry run
  }

  // ── Find unused files ───────────────────────────────────────────────────────
  const { data: unused, error: listError } = await adminClient.rpc(
    "unused_storage_objects",
  );
  if (listError) return json({ error: listError.message }, 500);

  const files = (unused ?? []) as { bucket_id: string; name: string; size: number }[];
  const totalBytes = files.reduce((sum, f) => sum + Number(f.size ?? 0), 0);

  if (dryRun) {
    return json({ dryRun: true, count: files.length, totalBytes, files });
  }

  // ── Delete, per bucket, in chunks of 100 ────────────────────────────────────
  const byBucket = new Map<string, string[]>();
  for (const f of files) {
    byBucket.set(f.bucket_id, [...(byBucket.get(f.bucket_id) ?? []), f.name]);
  }

  const deleted: string[] = [];
  const errors: { bucket: string; message: string }[] = [];
  for (const [bucket, paths] of byBucket) {
    for (let i = 0; i < paths.length; i += 100) {
      const chunk = paths.slice(i, i + 100);
      const { data, error } = await adminClient.storage.from(bucket).remove(chunk);
      if (error) errors.push({ bucket, message: error.message });
      for (const obj of data ?? []) deleted.push(`${bucket}/${obj.name}`);
    }
  }

  return json({ dryRun: false, count: deleted.length, totalBytes, deleted, errors });
});
