// Public. Streams a lesson video (or its poster) that was uploaded to R2, with
// support for Range requests so the player can seek and start quickly.
export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  if (!env.BUCKET) return Response.json({ error: "storage_not_configured" }, { status: 500 });

  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  const kind = url.searchParams.get("kind") === "poster" ? "poster" : "video";
  if (!id) return Response.json({ error: "not_found" }, { status: 404 });

  const row = await env.DB.prepare("SELECT video_key, poster_key, published FROM academy_lessons WHERE id = ?").bind(id).first();
  const key = row && (kind === "poster" ? row.poster_key : row.video_key);
  if (!key) return Response.json({ error: "not_found" }, { status: 404 });

  const obj = await env.BUCKET.get(key, { range: request.headers });
  if (!obj) return Response.json({ error: "not_found" }, { status: 404 });

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", "public, max-age=86400");
  if (!headers.get("content-type")) headers.set("content-type", kind === "poster" ? "image/jpeg" : "video/mp4");

  let status = 200;
  const r = obj.range;
  if (r && request.headers.get("range")) {
    let start = 0, end = obj.size - 1;
    if (typeof r.suffix === "number") { start = Math.max(0, obj.size - r.suffix); }
    else {
      if (typeof r.offset === "number") start = r.offset;
      if (typeof r.length === "number") end = Math.min(obj.size - 1, start + r.length - 1);
    }
    status = 206;
    headers.set("Content-Range", "bytes " + start + "-" + end + "/" + obj.size);
    headers.set("Content-Length", String(end - start + 1));
  } else {
    headers.set("Content-Length", String(obj.size));
  }
  return new Response(request.method === "HEAD" ? null : obj.body, { status, headers });
}
