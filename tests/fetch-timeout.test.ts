import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchWithTimeout } from "../src/lib/fetch-timeout";

/** A server that never answers: only the signal ends the request. */
const silent: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    const fail = () => reject(new DOMException("Aborted", "AbortError"));
    if (init?.signal?.aborted) fail();
    init?.signal?.addEventListener("abort", fail);
  });

test("a request that is never answered fails, so the next sync can run", async () => {
  await assert.rejects(fetchWithTimeout(5, silent)("https://example.test"), {
    name: "AbortError",
  });
});

test("the caller's own signal still ends the request", async () => {
  const caller = new AbortController();
  const request = fetchWithTimeout(50, silent)("https://example.test", {
    signal: caller.signal,
  });
  caller.abort();
  await assert.rejects(request, { name: "AbortError" });
});
