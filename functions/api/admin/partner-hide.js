import { checkAdminSecret } from "../../_lib/auth.js";
import { ensureHiddenColumn } from "../../_lib/partner-hidden.js";

// Admin: move a partner out of the common list ("hide") or back into it. Nothing is deleted or blocked,
// and the partner's own login and cabinet are not affected.
//   POST { id, hidden: true | false }
export async function onRequestPost(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  try {
    const body = await request.json().catch(() => ({}));
    const id = Number(body.id);
    if (!id) return Response.json({ error: "invalid_request" }, { status: 400 });
    const exists = await env.DB.prepare("SELECT id FROM partners WHERE id = ?").bind(id).first();
    if (!exists) return Response.json({ error: "not_found" }, { status: 404 });
    if (!(await ensureHiddenColumn(env.DB))) return Response.json({ error: "server_error" }, { status: 500 });
    if (body.hidden) {
      await env.DB.prepare("UPDATE partners SET hidden_at = datetime('now') WHERE id = ? AND hidden_at IS NULL").bind(id).run();
    } else {
      await env.DB.prepare("UPDATE partners SET hidden_at = NULL WHERE id = ?").bind(id).run();
    }
    const r = await env.DB.prepare("SELECT hidden_at FROM partners WHERE id = ?").bind(id).first();
    return Response.json({ ok: true, hiddenAt: (r && r.hidden_at) || null });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
