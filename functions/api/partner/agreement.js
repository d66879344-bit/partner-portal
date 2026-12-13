import { getPartnerId } from "../../_lib/auth.js";
import { ensureAgreementTables, nowSql, parsePoints } from "../../_lib/agreements.js";

// Partner: read the working agreement the admin asked them to confirm, and confirm it.
//   GET  -> { agreement: null }  or  { agreement: { state: "waiting" | "accepted", name, points, version, ... } }
//   POST { action: "confirm", version } -> stores an exact copy of the wording the partner accepted.
// "version" is the text's last-change time as the partner saw it, so a text the admin edited a
// moment earlier is never confirmed unseen.
async function load(db, partnerId) {
  return db.prepare(
    `SELECT pa.requested_at, pa.accepted_at, pa.accepted_name, pa.accepted_intro, pa.accepted_points,
            a.id AS agreement_id, a.name, a.intro, a.points, a.updated_at
     FROM partner_agreements pa LEFT JOIN agreements a ON a.id = pa.agreement_id WHERE pa.partner_id = ?`
  ).bind(partnerId).first();
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const partnerId = await getPartnerId(request, env);
  if (!partnerId) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  try {
    if (!(await ensureAgreementTables(env.DB))) return Response.json({ ok: true, agreement: null });
    const r = await load(env.DB, partnerId);
    if (!r) return Response.json({ ok: true, agreement: null });
    if (r.accepted_at) {
      return Response.json({ ok: true, agreement: {
        state: "accepted", name: r.accepted_name || r.name || "", intro: r.accepted_intro || "", points: parsePoints(r.accepted_points),
        requestedAt: r.requested_at, acceptedAt: r.accepted_at,
      } });
    }
    if (!r.agreement_id) return Response.json({ ok: true, agreement: null }); // the text was removed before it was confirmed
    return Response.json({ ok: true, agreement: {
      state: "waiting", name: r.name, intro: r.intro || "", points: parsePoints(r.points), version: r.updated_at,
      requestedAt: r.requested_at, acceptedAt: null,
    } });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const partnerId = await getPartnerId(request, env);
  if (!partnerId) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  try {
    if (!(await ensureAgreementTables(env.DB))) return Response.json({ error: "server_error" }, { status: 500 });
    const body = await request.json().catch(() => ({}));
    if (body.action !== "confirm") return Response.json({ error: "invalid_request" }, { status: 400 });
    const r = await load(env.DB, partnerId);
    if (!r || !r.agreement_id) return Response.json({ error: "no_agreement" }, { status: 400 });
    if (r.accepted_at) return Response.json({ ok: true, acceptedAt: r.accepted_at }); // already confirmed: nothing to do
    if (String(body.version || "") !== String(r.updated_at)) return Response.json({ error: "changed" }, { status: 409 });
    const now = nowSql();
    await env.DB.prepare("UPDATE partner_agreements SET accepted_at = ?, accepted_name = ?, accepted_intro = ?, accepted_points = ? WHERE partner_id = ? AND accepted_at IS NULL")
      .bind(now, r.name, r.intro || "", r.points, partnerId).run();
    return Response.json({ ok: true, acceptedAt: now });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
