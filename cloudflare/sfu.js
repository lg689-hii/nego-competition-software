// The browser never supplies a remote session or track identifier. The room
// resolves peer IDs to the current epoch's published tracks after authorisation.
async function calls(env, path, body, method = "POST") {
  const r = await fetch(
    "https://rtc.live.cloudflare.com/v1/apps/" +
      env.SFU_APP_ID +
      "/sessions/" +
      path,
    {
      method,
      headers: {
        Authorization: "Bearer " + env.SFU_APP_SECRET,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  if (!r.ok) throw Error("Cloudflare Realtime request failed");
  const data = await r.json();
  if (data.errorCode || data.tracks?.some((x) => x.errorCode))
    throw Error("Realtime track error");
  return data;
}
export function dispose(env, p) {
  const session = p.sfu;
  p.sfu = null;
  if (session?.id && session.mids.size) {
    return calls(
      env,
      session.id + "/tracks/close",
      { tracks: [...session.mids].map((mid) => ({ mid })), force: true },
      "PUT",
    ).catch(() => {});
  }
}
export async function broker(room, p, msg) {
  const { env, epoch } = room;
  const current = () =>
    epoch === room.epoch && room.clients.get(p.id) === p && p.inRoom;
  if (!p.useSFU || msg.epoch !== epoch || !current()) return;
  if (p.busySFU) return;
  p.busySFU = true;
  try {
    let result,
      session = p.sfu;
    if (
      msg.op === "publish" &&
      !session &&
      msg.description?.type === "offer" &&
      msg.mids?.length === 2
    ) {
      const { sessionId } = await calls(env, "new", {});
      if (!current()) return;
      const tracks = msg.mids.map((mid) => ({
        location: "local",
        mid,
        trackName: crypto.randomUUID(),
      }));
      result = await calls(env, sessionId + "/tracks/new", {
        sessionDescription: msg.description,
        tracks,
      });
      if (!current()) return;
      session = p.sfu = {
        id: sessionId,
        tracks,
        mids: new Set(msg.mids),
        pulled: new Set(),
      };
      room.broadcast();
    } else if (msg.op === "pull" && session) {
      const other = room.clients.get(msg.to);
      if (
        !other?.sfu ||
        other.sid !== msg.sid ||
        !room.together(p, other) ||
        session.pulled.has(other.sid)
      )
        throw Error();
      const tracks = other.sfu.tracks.map(({ trackName }) => ({
        location: "remote",
        trackName,
        sessionId: other.sfu.id,
      }));
      result = await calls(env, session.id + "/tracks/new", { tracks });
      if (!current() || room.clients.get(other.id) !== other) return;
      session.pulled.add(other.sid);
      for (const t of result.tracks) session.mids.add(t.mid);
    } else if (
      msg.op === "answer" &&
      session &&
      msg.description?.type === "answer"
    ) {
      result = await calls(
        env,
        session.id + "/renegotiate",
        { sessionDescription: msg.description },
        "PUT",
      );
    } else throw Error();
    if (current())
      room.send(p, {
        type: "sfu",
        epoch,
        request: msg.request,
        description: result.sessionDescription,
        mids: result.tracks?.map((t) => t.mid),
      });
  } catch {
    if (current())
      room.send(p, { type: "sfu", epoch, request: msg.request, error: true });
  } finally {
    p.busySFU = false;
  }
}
