import { test } from "node:test";
import assert from "node:assert/strict";
import { NegotiationRoom } from "../cloudflare/room.js";
import { relay } from "../cloudflare/worker.js";
import { broker } from "../cloudflare/sfu.js";

function setup() {
  const room = new NegotiationRoom({ waitUntil() {} }, {});
  room.minutes = 90;
  room.remaining = 5400000;
  function peer(id, side, inRoom = true) {
    const inbox = [];
    const p = {
      id,
      sid: crypto.randomUUID(),
      side,
      inRoom,
      host: side === "Panel",
      name: id,
      inbox,
      socket: {
        send: (m) => inbox.push(typeof m === "string" ? JSON.parse(m) : m),
        close() {},
      },
    };
    room.clients.set(id, p);
    return p;
  }
  return {
    room,
    a: peer("alice", "Team A"),
    a2: peer("ann", "Team A"),
    b: peer("ben", "Team B"),
    judge: peer("judge", "Panel"),
    waiting: peer("wait", "Team A", false),
  };
}
test("Only admitted teammates can receive team chat, including when the client forges sender and audience", () => {
  const { room, a, a2, b, judge, waiting } = setup();
  const msg = {
    type: "chat",
    channel: "team",
    text: "hello",
    epoch: 0,
    to: b.id,
    from: b.id,
    side: b.side,
    name: b.name,
  };
  room.handle(waiting, msg);
  room.handle(a, msg);
  assert.equal(a2.inbox.length, 1);
  assert.equal(a2.inbox[0].from, a.id);
  assert.equal(a2.inbox[0].name, "alice");
  for (const p of [b, judge, waiting]) assert.deepEqual(p.inbox, []);
  room.handle(judge, msg);
  assert.equal(a2.inbox.length, 1);
  room.split();
  room.handle(a, { ...msg, channel: "all" });
  assert.deepEqual(b.inbox, []);
  room.handle(a, { ...msg, epoch: 1, channel: "all" });
  for (const p of [a2, b, judge]) assert.equal(p.inbox.at(-1).text, "hello");
  assert.deepEqual(waiting.inbox, []);
});
test("Caucus boundaries apply to signalling, relayed frames and SFU subscriptions", async () => {
  const { room, a, a2, b } = setup();
  room.split();
  for (const p of [b, a2]) {
    p.fallback = new Set([a.sid]);
    room.handle(a, {
      type: "signal",
      to: p.id,
      epoch: 1,
      sid: p.sid,
      signal: "offer",
    });
  }
  a.audio = true;
  const data = new ArrayBuffer(90);
  new DataView(data).setUint8(4, 1);
  room.forward(a, data);
  assert.equal(a2.inbox.length, 1);
  new DataView(data).setUint32(0, 1);
  room.forward(a, data);
  assert.equal(a2.inbox.length, 2);
  assert.equal(a2.inbox[1], data);
  assert.deepEqual(b.inbox, []);
  a.useSFU = true;
  a.sfu = { pulled: new Set() };
  b.sfu = { tracks: [] };
  await broker(room, a, { epoch: 1, op: "pull", to: b.id, sid: b.sid });
  assert.equal(a.inbox.at(-1).error, true);
});
test("Stage transitions and control broadcasts follow host authority", async () => {
  const { room, a, judge } = setup();
  const stage = { type: "stage", stage: "Preparation", auto: true };
  room.handle(a, stage);
  assert.equal(room.stage, "Negotiation");
  room.handle(judge, stage);
  assert.equal(room.caucus, true);
  room.deadline = Date.now() - 1;
  room.tick();
  assert.equal(room.stage, "Negotiation");
  assert.equal(room.caucus, false);
  room.handle(a, { type: "help" });
  assert.deepEqual(judge.inbox.at(-1).help, ["alice"]);
  assert.deepEqual(a.inbox.at(-1).help, []);
  const command = (action, text) =>
    room.fetch(
      new Request("https://internal/control", {
        method: "POST",
        body: JSON.stringify({ action, text }),
      }),
    );
  const before = room.deadline;
  await command("extend");
  assert.equal(room.deadline, before + 60000);
  await command("broadcast", "Two minutes left");
  assert.ok(
    a.inbox.some((x) => x.type === "notice" && x.text === "Two minutes left"),
  );
  assert.deepEqual(
    await (await command("resolve")).json().then((x) => x.help),
    [],
  );
});

test("TURN credentials are scoped to enabled events and browser-compatible ports", async (t) => {
  const env = {
    TURN_EVENTS: "a, b",
    TURN_KEY_ID: "k",
    TURN_API_TOKEN: "secret",
  };
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      iceServers: [
        { urls: "stun:server:53" },
        {
          urls: [
            "turn:server:53?transport=udp",
            "turns:server:443?transport=tcp",
          ],
          credential: "temporary",
        },
      ],
    }),
  );
  assert.deepEqual(await relay(env, "other"), []);
  assert.equal(mock.mock.callCount(), 0);
  assert.deepEqual(await relay(env, "b"), [
    { urls: ["turns:server:443?transport=tcp"], credential: "temporary" },
  ]);
  const request = mock.mock.calls[0].arguments[1];
  assert.equal(request.headers.Authorization, "Bearer secret");
  assert.equal(JSON.parse(request.body).ttl, 14400);
});

test("SFU registration and subscriptions use broker-owned session and track names", async (t) => {
  const { room, a, a2 } = setup();
  room.env = { SFU_APP_ID: "app", SFU_APP_SECRET: "secret" };
  const requests = [];
  let count = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const body = JSON.parse(options.body);
    requests.push({ url, body, options });
    if (url.endsWith("/sessions/new"))
      return Response.json({ sessionId: "session" + ++count });
    if (url.endsWith("/tracks/new"))
      return Response.json({
        tracks: [{ mid: "2" }, { mid: "3" }],
        sessionDescription: {
          type: body.sessionDescription ? "answer" : "offer",
        },
      });
    return Response.json({});
  });
  for (const p of [a, a2]) {
    p.useSFU = true;
    await broker(room, p, {
      epoch: 0,
      op: "publish",
      description: { type: "offer" },
      mids: ["0", "1"],
    });
    assert.equal(p.inbox.at(-1).description.type, "answer");
  }
  await broker(room, a, {
    epoch: 0,
    op: "pull",
    to: a2.id,
    sid: a2.sid,
    sessionId: "forged",
  });
  assert.equal(requests.at(-1).options.headers.Authorization, "Bearer secret");
  assert.equal(requests.at(-1).body.tracks[0].sessionId, "session2");
  assert.equal(
    requests.at(-1).body.tracks[0].trackName,
    a2.sfu.tracks[0].trackName,
  );
  assert.equal(a.inbox.at(-1).description.type, "offer");
  room.split();
  assert.equal(a.sfu, null);
  assert.equal(
    requests.filter((r) => r.url.endsWith("/tracks/close")).length,
    2,
  );
});

test("Automatic stages fit the slot and stopping preserves the remaining time", () => {
  const { room, judge, a } = setup();
  const msg = { type: "stage", stage: "Preparation", auto: true };
  room.handle(judge, {
    ...msg,
    plan: { Preparation: 5, Negotiation: 90, Reflection: 5, Feedback: 10 },
  });
  assert.equal(room.automatic, false);
  room.handle(judge, msg);
  assert.equal(room.plan.Negotiation, 70);
  assert.equal(
    Object.values(room.plan).reduce((a, b) => a + b),
    90,
  );
  room.deadline = Date.now() + 10000;
  room.handle(a, { type: "stopStages" });
  assert.equal(room.automatic, true);
  room.handle(judge, { type: "stopStages" });
  assert.equal(room.automatic, false);
  assert.ok(room.remaining <= 10000 && room.remaining > 9000);
  assert.equal(room.deadline, null);
});
