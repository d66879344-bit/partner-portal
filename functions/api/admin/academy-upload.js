import { checkAdminSecret } from "../../_lib/auth.js";
import { ensureAcademy } from "../../_lib/academy.js";

// Admin: upload a lesson video (mp4/webm) or its poster picture to R2.
const VIDEO_TYPES = { "video/mp4": "mp4", "video/webm": "webm" };
const IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_VIDEO = 95 * 1024 * 1024; // Cloudflare Pages accepts request bodies up to 100 MB
const MAX_IMAGE = 3 * 1024 * 1024;

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  if (!env.BUCKET) return Response.json({ error: "storage_not_configured" }, { status: 500 });

  try {
    await ensureAcademy(env);
    const form = await request.formData();
    const id = Number(form.get("id"));
    const kind = form.get("kind") === "poster" ? "poster" : "video";
    const file = form.get("file");
    if (!id) return Response.json({ error: "invalid_request" }, { status: 400 });
    if (!(file instanceof File) || file.size === 0) return Response.json({ error: "file_required" }, { status: 400 });

    const types = kind === "poster" ? IMAGE_TYPES : VIDEO_TYPES;
    const ext = types[file.type];
    if (!ext) return Response.json({ error: "invalid_type" }, { status: 400 });
    if (file.size > (kind === "poster" ? MAX_IMAGE : MAX_VIDEO)) return Response.json({ error: "file_too_large" }, { status: 400 });

    const row = await env.DB.prepare("SELECT id, video_key, poster_key FROM academy_lessons WHERE id = ?").bind(id).first();
    if (!row) return Response.json({ error: "not_found" }, { status: 404 });

    const key = "academy/" + id + "-" + kind + "-" + Date.now() + "." + ext;
    await env.BUCKET.put(key, file, { httpMetadata: { contentType: file.type } });

    const old = kind === "poster" ? row.poster_key : row.video_key;
    if (kind === "poster") {
      await env.DB.prepare("UPDATE academy_lessons SET poster_key = ?, poster_url = NULL, touched = 1, updated_at = datetime('now') WHERE id = ?").bind(key, id).run();
    } else {
      const dur = Math.max(0, Math.min(36000, Number(form.get("duration")) || 0));
      await env.DB.prepare(
        "UPDATE academy_lessons SET video_key = ?, video_url = NULL, duration_sec = CASE WHEN ? > 0 THEN ? ELSE duration_sec END, touched = 1, updated_at = datetime('now') WHERE id = ?"
      ).bind(key, dur, dur, id).run();
    }
    if (old) { try { await env.BUCKET.delete(old); } catch (e) {} }
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
