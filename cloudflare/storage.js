// Only the container's outbound interception can reach these operations.
// There is no public HTTP route for the storage API.
export async function storage(request, env) {
  const path = new URL(request.url).pathname;
  if (path === "/events" && request.method === "GET") {
    const events = new Map();
    let cursor = "",
      part = -1;
    while (true) {
      const { results } = await env.DB.prepare(
        "SELECT event,part,ciphertext FROM event_parts WHERE (event,part)>(?,?) ORDER BY event,part LIMIT 6",
      )
        .bind(cursor, part)
        .all();
      for (const row of results) {
        cursor = row.event;
        part = row.part;
        events.set(cursor, (events.get(cursor) || "") + row.ciphertext);
      }
      if (results.length < 6) break;
    }
    return Response.json([...events.values()]);
  }
  const account = path.match(/^\/account\/([a-f0-9]{64})$/);
  if (account) {
    if (request.method === "GET") {
      const value = await env.DB.prepare(
        "SELECT ciphertext FROM accounts WHERE id=?",
      )
        .bind(account[1])
        .first("ciphertext");
      return new Response(value || "");
    }
    if (request.method === "PUT") {
      await env.DB.prepare("INSERT OR REPLACE INTO accounts VALUES(?,?)")
        .bind(account[1], await request.text())
        .run();
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 405 });
  }
  const parts = path.match(
    /^\/(event|file)\/([a-f0-9]{16})(?:\/([a-f0-9]{16}))?$/,
  );
  if (!parts) return new Response(null, { status: 404 });
  const [, kind, id, key] = parts;
  if ((kind === "file") !== Boolean(key))
    return new Response(null, { status: 404 });
  if (kind === "file" && key) {
    const file = id + "/" + key;
    if (request.method === "PUT") {
      await env.BRIEFS.put(file, await request.arrayBuffer());
      return new Response(null, { status: 204 });
    }
    const result = await env.BRIEFS.get(file);
    return result
      ? new Response(result.body)
      : new Response(null, { status: 404 });
  }
  if (request.method === "GET") {
    let data = "",
      part = -1;
    while (true) {
      const { results } = await env.DB.prepare(
        "SELECT part,ciphertext FROM event_parts WHERE event=? AND part>? ORDER BY part LIMIT 6",
      )
        .bind(id, part)
        .all();
      for (const row of results) {
        part = row.part;
        data += row.ciphertext;
      }
      if (results.length < 6) break;
    }
    return new Response(data);
  }
  const remove = env.DB.prepare("DELETE FROM event_parts WHERE event=?").bind(
    id,
  );
  if (request.method === "PUT") {
    const data = await request.text();
    const statements = [remove];
    for (let i = 0; i < data.length; i += 400000) {
      statements.push(
        env.DB.prepare("INSERT INTO event_parts VALUES (?,?,?)").bind(
          id,
          i / 400000,
          data.slice(i, i + 400000),
        ),
      );
    }
    await env.DB.batch(statements);
  } else if (request.method === "DELETE") {
    let page;
    do {
      page = await env.BRIEFS.list({ prefix: id + "/", cursor: page?.cursor });
      if (page.objects.length)
        await env.BRIEFS.delete(page.objects.map((x) => x.key));
    } while (page.truncated);
    await remove.run();
  } else return new Response(null, { status: 405 });
  return new Response(null, { status: 204 });
}
