// Users authenticate with Negotiate!. Only the Worker can issue a room ticket.
export { NegotiationRoom } from "./room.js";

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function origin(request, env) {
  const incoming = new URL(request.url);
  if (env.API) return env.API.getByName("competition").fetch(request);
  // The private link needs no public hostname, so plain HTTP stays inside the tunnel.
  const vpc = env.ACCORD_ORIGIN ? null : env.API_VPC;
  if (!env.ACCORD_ORIGIN && !vpc)
    return json({ detail: "Configure the Negotiate! API origin." }, 503);
  const url = new URL(env.ACCORD_ORIGIN || "http://127.0.0.1:3100");
  if (
    !vpc &&
    url.protocol !== "https:" &&
    url.hostname !== "127.0.0.1"
  )
    return json({ detail: "HTTPS origin required." }, 503);
  url.pathname = incoming.pathname;
  url.search = incoming.search;
  const headers = new Headers();
  for (const key of [
    "content-type",
    "cf-connecting-ip",
    "x-event",
    "x-workspace",
    "x-access",
    "x-accord",
    "cookie",
  ]) {
    if (request.headers.has(key)) headers.set(key, request.headers.get(key));
  }
  headers.set("x-base", incoming.origin);
  if (env.ACCESS_CLIENT_ID && env.ACCESS_CLIENT_SECRET) {
    headers.set("CF-Access-Client-Id", env.ACCESS_CLIENT_ID);
    headers.set("CF-Access-Client-Secret", env.ACCESS_CLIENT_SECRET);
  }
  const init = {
    method: request.method,
    headers,
    body: request.body,
    redirect: "manual",
  };
  if (!vpc) return fetch(url, init);
  try {
    return await vpc.fetch(url, init);
  } catch {
    return json({ detail: "The competition server is unavailable." }, 503);
  }
}

export async function relay(env, event) {
  // Do not subsidise TURN usage for the public demo or unrelated competitions.
  if (
    !env.TURN_EVENTS?.split(",")
      .map((s) => s.trim())
      .includes(event)
  )
    return [];
  if (!env.TURN_KEY_ID || !env.TURN_API_TOKEN)
    throw Error("Missing relay credentials");
  const res = await fetch(
    "https://rtc.live.cloudflare.com/v1/turn/keys/" +
      encodeURIComponent(env.TURN_KEY_ID) +
      "/credentials/generate-ice-servers",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.TURN_API_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ttl: 14400 }),
    },
  );
  if (!res.ok) throw Error("Could not generate relay credentials");
  const { iceServers } = await res.json();
  const list = [iceServers]
    .flat()
    .map((x) => ({
      ...x,
      urls: [x.urls]
        .flat()
        .filter((url) => !url.includes(":53?") && !url.endsWith(":53")),
    }))
    .filter((x) => x.urls.length);
  if (!list.some((x) => x.urls.some((url) => /^turns?:/.test(url))))
    throw Error("Missing TURN endpoints");
  return list;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path.startsWith("/call/")) {
      const room = path.slice(6);
      if (
        request.method !== "GET" ||
        !/^[a-f0-9]{16}-[a-zA-Z0-9]{1,64}$/.test(room) ||
        request.headers.get("Upgrade")?.toLowerCase() !== "websocket"
      )
        return new Response(null, { status: 400 });
      if (
        request.headers.get("Origin") !== url.origin &&
        !(
          env.LOCAL_DEV === "true" &&
          /^https?:\/\/(localhost|127\.0\.0\.1):5173$/.test(
            request.headers.get("Origin"),
          )
        )
      )
        return new Response(null, { status: 403 });
      return env.ROOMS.getByName(room).fetch(request);
    }
    if (!path.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (request.method === "POST" && !/^\/api\/[a-zA-Z0-9/]+$/.test(path))
      return json({ detail: "Invalid path." }, 400);
    if (path.startsWith("/api/agreement/") && request.method === "POST") {
      const url = new URL(request.url);
      url.pathname = path.replace("/agreement/", "/video/");
      const auth = await origin(
        new Request(url, {
          method: "POST",
          headers: request.headers,
          body: "{}",
        }),
        env,
      );
      if (!auth.ok) return auth;
      const identity = await auth.json();
      const admitted = await env.ROOMS.getByName(identity.room).fetch(
        "https://internal/admission",
        { method: "POST", body: JSON.stringify(identity) },
      );
      if (!admitted.ok)
        return json(
          { detail: "Join the meeting to update its agreement." },
          403,
        );
    }
    const response = await origin(request, env);
    if (path === "/api/operations" && response.ok) {
      const { event, ids, action, text } = await response.json();
      const entries = await Promise.all(
        ids.map(async (id) => {
          const res = await env.ROOMS.getByName(event + "-" + id).fetch(
            "https://internal/control",
            { method: "POST", body: JSON.stringify({ action, text }) },
          );
          return [id, await res.json()];
        }),
      );
      return json(Object.fromEntries(entries));
    }
    if (
      !response.ok ||
      !/^\/api\/video\/[a-zA-Z0-9]+$/.test(path) ||
      request.method !== "POST"
    )
      return response;
    const identity = await response.json();
    if (!identity.room || !identity.id)
      return json({ detail: "Meeting access denied." }, 403);
    identity.useSFU = Boolean(
      env.SFU_APP_ID &&
      env.SFU_APP_SECRET &&
      env.SFU_EVENTS?.split(",")
        .map((x) => x.trim())
        .includes(identity.event),
    );
    let iceServers = [];
    if (!url.searchParams.has("renew")) {
      try {
        iceServers = await relay(env, identity.event);
      } catch {
        return json(
          {
            detail:
              "The Cloudflare relay is unavailable. Ask the organiser to check TURN settings.",
          },
          503,
        );
      }
    }
    const result = await env.ROOMS.getByName(identity.room).fetch(
      "https://internal/ticket",
      { method: "POST", body: JSON.stringify(identity) },
    );
    if (!result.ok) return result;
    return json({ identity, ticket: await result.text(), iceServers });
  },
};
