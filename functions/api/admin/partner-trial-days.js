import { checkAdminSecret } from "../../_lib/auth.js";
import { ensureTrialDays } from "../../_lib/trial.js";

// Admin sets a partner's own trial length in days (1-365). An empty value or 0
// clears it, which means the standard 30 days. The trial still starts with the
// partner's first completed order; only its length changes.
export async function onRequestPost(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });

  try {
    const body = await request.json().catch(() => ({}));
    const id = Number(body.id);
    if (!id) return Response.json({ error: "invalid_request" }, { status: 400 });

    let days = null;
    const raw = body.days;
    if (raw !== null && raw !== undefined && String(raw).trim() !== "") {
      const n = Math.round(Number(raw));
      if (!(n >= 0 && n <= 365)) return Response.json({ error: "invalid_days" }, { status: 400 });
      days = n >= 1 ? n : null;
    }

    if (!(await ensureTrialDays(env))) return Response.json({ error: "server_error" }, { status: 500 });
    await env.DB.prepare("UPDATE partners SET trial_days = ? WHERE id = ?").bind(days, id).run();
    return Response.json({ ok: true, trialDays: days });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
