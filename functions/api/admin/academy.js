import { checkAdminSecret } from "../../_lib/auth.js";
import { ensureAcademy } from "../../_lib/academy.js";

// Admin: list lessons (GET) and change them (POST: save / create / move / delete).
function clean(v, max) { return String(v == null ? "" : v).trim().slice(0, max); }
function slugify(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "lesson";
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  try {
    await ensureAcademy(env);
    const res = await env.DB.prepare("SELECT * FROM academy_lessons ORDER BY sort_order, id").all();
    return Response.json({
      ok: true,
      storage: !!env.BUCKET,
      lessons: (res.results || []).map((r) => ({
        id: r.id, slug: r.slug, section: r.section, title: r.title, description: r.description, steps: r.steps,
        sortOrder: r.sort_order, videoUrl: r.video_url || "", hasUploadedVideo: !!r.video_key,
        posterUrl: r.poster_url || "", hasUploadedPoster: !!r.poster_key,
        duration: r.duration_sec || 0, published: !!r.published,
      })),
    });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  let b;
  try { b = await request.json(); } catch (e) { return Response.json({ error: "invalid_request" }, { status: 400 }); }

  try {
    await ensureAcademy(env);
    const action = b.action;

    if (action === "create") {
      const title = clean(b.title, 140);
      if (!title) return Response.json({ error: "title_required" }, { status: 400 });
      const max = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM academy_lessons").first();
      const slug = slugify(title) + "-" + Date.now().toString(36);
      const r = await env.DB.prepare(
        "INSERT INTO academy_lessons (slug, section, title, description, steps, sort_order, published, touched) VALUES (?, ?, ?, '', '', ?, 0, 1)"
      ).bind(slug, clean(b.section, 80), title, (max && max.m || 0) + 10).run();
      return Response.json({ ok: true, id: r.meta.last_row_id });
    }

    const id = Number(b.id);
    if (!id) return Response.json({ error: "invalid_request" }, { status: 400 });
    const row = await env.DB.prepare("SELECT * FROM academy_lessons WHERE id = ?").bind(id).first();
    if (!row) return Response.json({ error: "not_found" }, { status: 404 });

    if (action === "save") {
      const title = clean(b.title, 140);
      if (!title) return Response.json({ error: "title_required" }, { status: 400 });
      const videoUrl = clean(b.videoUrl, 500);
      const posterUrl = clean(b.posterUrl, 500);
      // A web address typed here replaces an uploaded file; leaving it empty keeps the upload.
      const dropVideoKey = videoUrl && row.video_key ? 1 : 0;
      const dropPosterKey = posterUrl && row.poster_key ? 1 : 0;
      await env.DB.prepare(
        `UPDATE academy_lessons SET title = ?, section = ?, description = ?, steps = ?, video_url = ?, poster_url = ?,
           video_key = CASE WHEN ? = 1 THEN NULL ELSE video_key END,
           poster_key = CASE WHEN ? = 1 THEN NULL ELSE poster_key END,
           duration_sec = ?, published = ?, touched = 1, updated_at = datetime('now') WHERE id = ?`
      ).bind(
        title, clean(b.section, 80), clean(b.description, 600), clean(b.steps, 4000),
        videoUrl || null, posterUrl || null, dropVideoKey, dropPosterKey,
        Math.max(0, Math.min(36000, Number(b.duration) || 0)), b.published ? 1 : 0, id
      ).run();
      return Response.json({ ok: true });
    }

    if (action === "move") {
      const dir = Number(b.dir) < 0 ? -1 : 1;
      const all = (await env.DB.prepare("SELECT id FROM academy_lessons ORDER BY sort_order, id").all()).results || [];
      const i = all.findIndex((x) => x.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= all.length) return Response.json({ ok: true });
      const ids = all.map((x) => x.id);
      const t = ids[i]; ids[i] = ids[j]; ids[j] = t;
      for (let k = 0; k < ids.length; k++) {
        await env.DB.prepare("UPDATE academy_lessons SET sort_order = ? WHERE id = ?").bind((k + 1) * 10, ids[k]).run();
      }
      return Response.json({ ok: true });
    }

    if (action === "delete") {
      if (env.BUCKET) {
        if (row.video_key) { try { await env.BUCKET.delete(row.video_key); } catch (e) {} }
        if (row.poster_key) { try { await env.BUCKET.delete(row.poster_key); } catch (e) {} }
      }
      // Built-in lessons stay in the table (hidden) so they are not added again on the next visit.
      const builtin = ["register-documents","drivers-vehicles","price-list","working-agreement","trial-period","accept-complete-order","driver-link","special-ride","today-ride-pool","no-show-cancellations","invoices-payment"].indexOf(row.slug) !== -1;
      if (builtin) {
        await env.DB.prepare(
          "UPDATE academy_lessons SET published = 0, video_key = NULL, poster_key = NULL, video_url = NULL, poster_url = NULL, touched = 1 WHERE id = ?"
        ).bind(id).run();
        return Response.json({ ok: true, hidden: true });
      }
      await env.DB.prepare("DELETE FROM academy_lessons WHERE id = ?").bind(id).run();
      return Response.json({ ok: true });
    }

    return Response.json({ error: "invalid_request" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
