import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

test("Cloudflare storage reconstructs encrypted chunks, replaces events and expires only the corresponding files", async (t) => {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: "store",
          modules: true,
          script:
            readFileSync("cloudflare/storage.js", "utf8") +
            "\nexport default {fetch:storage}",
          d1Databases: ["DB"],
          r2Buckets: ["BRIEFS"],
        },
      ],
    }),
  );
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB");
  await db.exec(
    readFileSync("cloudflare/schema.sql", "utf8")
      .replaceAll("\n", " ")
      .replaceAll("; CREATE", ";\nCREATE"),
  );
  const call = (path, method = "GET", body) =>
    mf.dispatchFetch("http://storage.accord.internal/" + path, {
      method,
      body,
    });
  const user = "account/" + "0".repeat(64);
  assert.equal(await (await call(user)).text(), "");
  assert.equal((await call(user, "PUT", "encrypted")).status, 204);
  assert.equal(await (await call(user)).text(), "encrypted");
  const list = async () => await (await call("events")).json();
  const a = "1111111111111111",
    b = "eeeeeeeeeeeeeeee",
    key = "aaaaaaaaaaaaaaaa";
  const long = "AAA".repeat(880000);
  for (const [id, value] of [
    [a, long],
    [b, "second"],
  ]) {
    assert.equal((await call("event/" + id, "PUT", value)).status, 204);
    assert.equal((await call("file/" + id + "/" + key, "PUT", id)).status, 204);
  }
  assert.deepEqual(await list(), [long, "second"]);
  assert.equal(await (await call("event/" + a)).text(), long);
  assert.equal(await (await call("event/" + b)).text(), "second");
  await call("event/" + a, "PUT", "new");
  assert.deepEqual(await list(), ["new", "second"]);
  await call("event/" + a, "DELETE");
  assert.deepEqual(await list(), ["second"]);
  assert.equal((await call("file/" + a + "/" + key)).status, 404);
  assert.equal(await (await call("file/" + b + "/" + key)).text(), b);
});
