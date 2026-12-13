import { checkAdminSecret } from "../../_lib/auth.js";
import { ensureAgreementTables, normalizePoints, parsePoints, cleanIntro } from "../../_lib/agreements.js";

// Admin: list, create, edit and delete the working-agreement texts.
export async function onRequestGet(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  try {
    if (!(await ensureAgreementTables(env.DB))) return Response.json({ error: "server_error" }, { status: 500 });
    const { results } = await env.DB.prepare(
      `SELECT a.id, a.name, a.intro, a.points, a.updated_at,
              (SELECT COUNT(*) FROM partner_agreements pa WHERE pa.agreement_id = a.id) AS used,
              (SELECT COUNT(*) FROM partner_agreements pa WHERE pa.agreement_id = a.id AND pa.accepted_at IS NULL) AS waiting
       FROM agreements a ORDER BY a.name COLLATE NOCASE, a.id`
    ).all();
    const agreements = (results || []).map((a) => ({
      id: a.id, name: a.name, intro: a.intro || "", points: parsePoints(a.points), updatedAt: a.updated_at,
      usedBy: Number(a.used) || 0, waiting: Number(a.waiting) || 0,
    }));
    return Response.json({ ok: true, agreements });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  try {
    if (!(await ensureAgreementTables(env.DB))) return Response.json({ error: "server_error" }, { status: 500 });
    const body = await request.json().catch(() => ({}));
    const id = body.id ? Number(body.id) : 0;

    if (body.delete) {
      if (!id) return Response.json({ error: "invalid_request" }, { status: 400 });
      const waiting = await env.DB.prepare("SELECT COUNT(*) AS n FROM partner_agreements WHERE agreement_id = ? AND accepted_at IS NULL").bind(id).first();
      if (waiting && Number(waiting.n) > 0) return Response.json({ error: "in_use", count: Number(waiting.n) }, { status: 409 });
      // Partners who already accepted keep their own copy of the wording; only the link to the text is dropped.
      await env.DB.prepare("UPDATE partner_agreements SET agreement_id = NULL WHERE agreement_id = ?").bind(id).run();
      await env.DB.prepare("DELETE FROM agreements WHERE id = ?").bind(id).run();
      return Response.json({ ok: true });
    }

    const name = (body.name || "").toString().trim().slice(0, 80);
    const points = normalizePoints(body.points);
    const intro = cleanIntro(body.intro);
    if (!name || !points.length) return Response.json({ error: "invalid_request" }, { status: 400 });

    if (id) {
      const exists = await env.DB.prepare("SELECT id FROM agreements WHERE id = ?").bind(id).first();
      if (!exists) return Response.json({ error: "not_found" }, { status: 404 });
      await env.DB.prepare("UPDATE agreements SET name = ?, intro = ?, points = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(name, intro, JSON.stringify(points), id).run();
      return Response.json({ ok: true, id });
    }
    const r = await env.DB.prepare("INSERT INTO agreements (name, intro, points) VALUES (?, ?, ?)").bind(name, intro, JSON.stringify(points)).run();
    return Response.json({ ok: true, id: r.meta.last_row_id });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
