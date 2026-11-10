// Shared in-memory Supabase stand-in for context unit tests.
//
// Usage in a test file:
//   vi.mock("@/utils/supabase", async () => (await import("./supabaseMock")).supabaseModule);
//   vi.mock("@/hooks/useAuth", async () => (await import("./supabaseMock")).useAuthModule);
//
// Every query-builder chain is recorded in `db.chains`. The awaited result of a
// chain is `db.results["<table>.<verb>"]`, falling back to `db.results["<verb>"]`
// (verb = first call of the chain: select / insert / update / delete / upsert).
// `supabase.rpc(fn, args)` is recorded as a chain on table `fn` with verb "rpc".
// A `select` chain ending in `single()`/`maybeSingle()` whose configured data is
// an array returns the row matching its `eq()` filters (or null), so the list
// configured for a table doubles as that table's contents.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import {
  createElement,
  useContext,
  type ComponentType,
  type Context,
  type PropsWithChildren,
} from "react";
import { expect, vi, type Mock } from "vitest";

type Result = { data?: unknown; error?: unknown };
type Call = { op: string; args: unknown[] };
type AnyMock = Mock<(...args: any[]) => any>;

export const STORAGE_BASE = "https://proj.supabase.co/storage/v1/object/public/";

export const db = {
  chains: [] as { table: string; calls: Call[] }[],
  results: {} as Record<string, Result>,
  storage: {
    from: null as unknown as AnyMock,
    upload: null as unknown as AnyMock,
    getPublicUrl: null as unknown as AnyMock,
    remove: null as unknown as AnyMock,
  },
};

function builder(table: string) {
  const chain = { table, calls: [] as Call[] };
  db.chains.push(chain);
  const b: Record<string, unknown> = {};
  for (const op of [
    "rpc", "select", "insert", "update", "delete", "upsert",
    "eq", "order", "single", "maybeSingle",
  ]) {
    b[op] = (...args: unknown[]) => {
      chain.calls.push({ op, args });
      return b;
    };
  }
  b.then = (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) => {
    const verb = chain.calls[0]?.op ?? "select";
    let result = db.results[`${table}.${verb}`] ??
      db.results[verb] ?? { data: null, error: null };
    const oneRow = chain.calls.some((c) => c.op === "single" || c.op === "maybeSingle");
    if (verb === "select" && oneRow && Array.isArray(result.data)) {
      const filters = chain.calls.filter((c) => c.op === "eq").map((c) => c.args as [string, unknown]);
      const row = (result.data as Record<string, unknown>[]).find((r) =>
        filters.every(([col, val]) => r[col] === val),
      );
      result = { ...result, data: row ?? null };
    }
    return Promise.resolve(result).then(resolve, reject);
  };
  return b;
}

export const supabaseModule = {
  supabase: {
    from: (table: string) => builder(table),
    rpc: (fn: string, args: unknown) => (builder(fn).rpc as (a: unknown) => unknown)(args),
    storage: {
      from: (bucket: string) => {
        db.storage.from(bucket);
        return {
          upload: (...a: unknown[]) => db.storage.upload(bucket, ...a),
          getPublicUrl: (...a: unknown[]) => db.storage.getPublicUrl(bucket, ...a),
          remove: (...a: unknown[]) => db.storage.remove(bucket, ...a),
        };
      },
    },
  },
};

export const useAuthModule = {
  useAuth: () => ({ session: { user: { id: "admin-1" } } }),
};

/** Reset recorded calls/results and stub storage + fetch. Call in beforeEach. */
export function resetDb() {
  db.chains.length = 0;
  db.results = {};
  db.storage.from = vi.fn();
  db.storage.upload = vi.fn(async (_bucket: string, path: string) => ({
    data: { path },
    error: null,
  }));
  db.storage.getPublicUrl = vi.fn((bucket: string, path: string) => ({
    data: { publicUrl: `${STORAGE_BASE}${bucket}/${path}` },
  }));
  db.storage.remove = vi.fn(async () => ({ data: [], error: null }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(4) })),
  );
}

/** Calls of every chain on `table` whose first call is `op` (e.g. all inserts into "videos"). */
export function chainsFor(table: string, op: string) {
  return db.chains
    .filter((c) => c.table === table && c.calls[0]?.op === op)
    .map((c) => c.calls);
}

/** Render `Provider` in a fresh QueryClient and return a hook reading `ContextObj`. */
export async function renderProvider<T extends { isLoading: boolean }>(
  Provider: ComponentType<PropsWithChildren>,
  ContextObj: Context<T | undefined>,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: PropsWithChildren) =>
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(Provider, null, children),
    );
  const hook = renderHook(() => useContext(ContextObj)!, { wrapper });
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  return hook;
}
