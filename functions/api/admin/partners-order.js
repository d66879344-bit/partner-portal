import { checkAdminSecret } from "../../_lib/auth.js";
import { ensureSortColumn } from "../../_lib/partner-extras.js";

// Admin: save the team's own order of the partners list. The same order is used wherever an order
// asks for a partner. Send every partner id, top to bottom.
//   POST { order: [id, id, ...] }
export async function onRequestPost(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  try {
    const body = await request.json().catch(() => ({}));
    const order = Array.isArray(body.order) ? body.order.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
    if (!order.length || order.length > 5000 || new Set(order).size !== order.length) {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }
    if (!(await ensureSortColumn(env.DB))) return Response.json({ error: "server_error" }, { status: 500 });
    for (let i = 0; i < order.length; i += 50) {
      const chunk = order.slice(i, i + 50).map((id, j) =>
        env.DB.prepare("UPDATE partners SET sort_order = ? WHERE id = ?").bind(i + j + 1, id)
      );
      await env.DB.batch(chunk);
    }
    return Response.json({ ok: true, count: order.length });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
