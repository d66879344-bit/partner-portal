import { checkAdminSecret } from "../../_lib/auth.js";
import { ensureAgreementTables, nowSql } from "../../_lib/agreements.js";

// Admin: ask a partner to read and confirm a working agreement (request: true), change the text
// while it is still waiting, or withdraw the request (request: false). Once the partner has
// confirmed, the agreement is locked and cannot be withdrawn or replaced.
export async function onRequestPost(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  try {
    if (!(await ensureAgreementTables(env.DB))) return Response.json({ error: "server_error" }, { status: 500 });
    const body = await request.json().catch(() => ({}));
    const partnerId = Number(body.partnerId);
    if (!partnerId) return Response.json({ error: "invalid_request" }, { status: 400 });

    const partner = await env.DB.prepare("SELECT id, status FROM partners WHERE id = ?").bind(partnerId).first();
    if (!partner) return Response.json({ error: "not_found" }, { status: 404 });

    const current = await env.DB.prepare("SELECT accepted_at FROM partner_agreements WHERE partner_id = ?").bind(partnerId).first();
    if (current && current.accepted_at) return Response.json({ error: "already_accepted" }, { status: 409 });

    if (!body.request) {
      await env.DB.prepare("DELETE FROM partner_agreements WHERE partner_id = ?").bind(partnerId).run();
      return Response.json({ ok: true });
    }

    // Only a fully approved partner can be asked to confirm.
    if (partner.status !== "active") return Response.json({ error: "partner_not_active" }, { status: 409 });
    const agreementId = Number(body.agreementId);
    if (!agreementId) return Response.json({ error: "invalid_request" }, { status: 400 });
    const agreement = await env.DB.prepare("SELECT id FROM agreements WHERE id = ?").bind(agreementId).first();
    if (!agreement) return Response.json({ error: "agreement_not_found" }, { status: 404 });

    if (current) {
      await env.DB.prepare("UPDATE partner_agreements SET agreement_id = ? WHERE partner_id = ?").bind(agreementId, partnerId).run();
    } else {
      await env.DB.prepare("INSERT INTO partner_agreements (partner_id, agreement_id, requested_at) VALUES (?, ?, ?)")
        .bind(partnerId, agreementId, nowSql()).run();
    }
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
