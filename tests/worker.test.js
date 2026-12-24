import assert from "node:assert/strict";
import test from "node:test";
import worker from "../cloudflare/worker.js";

const request = () =>
  new Request("https://negotiate.example/api/market?x=1", {
    headers: { cookie: "accord=1", "x-other": "dropped" },
  });

test("API requests use the private link when no origin is set", async () => {
  let seen;
  const API_VPC = {
    fetch: async (url, init) => {
      seen = { url: String(url), headers: init.headers };
      return new Response("ok");
    },
  };
  const res = await worker.fetch(request(), { API_VPC });
  assert.equal(await res.text(), "ok");
  assert.equal(seen.url, "http://127.0.0.1:3100/api/market?x=1");
  assert.equal(seen.headers.get("x-base"), "https://negotiate.example");
  assert.equal(seen.headers.get("cookie"), "accord=1");
  assert.equal(seen.headers.has("x-other"), false);
});

test("an unreachable or missing API returns 503", async () => {
  const API_VPC = {
    fetch: async () => {
      throw Error("offline");
    },
  };
  assert.equal((await worker.fetch(request(), { API_VPC })).status, 503);
  assert.equal((await worker.fetch(request(), {})).status, 503);
});
