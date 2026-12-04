import "server-only";
import { randomUUID } from "node:crypto";
import { safeGetJSON } from "./blobsSafe";
import type { TesterFeedback } from "./testerFeedback";

// Where tester feedback is kept: Netlify Blobs (store "testerfeedback"), like
// the other small stores in the app. No extra account or secret. Each entry is
// its own record (key "fb/<time>/<random>"), so two people posting at the same
// moment never overwrite each other. Outside Netlify (a local run) it is kept
// in memory.

type Store = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  keys(prefix: string): Promise<string[]>;
};

const memory = new Map<string, unknown>();
const memoryStore: Store = {
  async get(key) {
    return memory.get(key) ?? null;
  },
  async set(key, value) {
    memory.set(key, value);
  },
  async keys(prefix) {
    return [...memory.keys()].filter((k) => k.startsWith(prefix));
  },
};

let cached: Store | null = null;

async function store(): Promise<Store> {
  if (cached) return cached;
  try {
    const { getStore } = await import("@netlify/blobs");
    // Fresh handle per call: a kept handle's token expires on a warm server.
    getStore({ name: "testerfeedback", consistency: "strong" });
    const blobs = () => getStore({ name: "testerfeedback", consistency: "strong" });
    cached = {
      get: (key) => safeGetJSON(blobs(), key),
      set: async (key, value) => {
        await blobs().setJSON(key, value);
      },
      keys: async (prefix) => (await blobs().list({ prefix })).blobs.map((b) => b.key),
    };
  } catch {
    cached = memoryStore; // not on Netlify (for example a local run)
  }
  return cached;
}

/** Most feedback posts we take from one person in a day, so nobody can flood the list. */
export const MAX_PER_DAY = 30;

export async function addFeedback(f: Omit<TesterFeedback, "id" | "at">, who: string): Promise<TesterFeedback | "too-many"> {
  const s = await store();
  const at = new Date().toISOString();
  const rl = `rl/${at.slice(0, 10)}/${who || "anyone"}`;
  const used = Number((await s.get(rl)) ?? 0) || 0;
  if (used >= MAX_PER_DAY) return "too-many";
  await s.set(rl, used + 1);
  const entry: TesterFeedback = { id: randomUUID(), at, ...f };
  await s.set(`fb/${at}/${entry.id}`, entry);
  return entry;
}

export async function listFeedback(): Promise<TesterFeedback[]> {
  const s = await store();
  const keys = await s.keys("fb/");
  const out = await Promise.all(keys.map((k) => s.get(k).catch(() => null)));
  return out.filter((e): e is TesterFeedback => !!e && typeof (e as TesterFeedback).at === "string");
}
