import { checkAdminSecret } from "../../_lib/auth.js";

// Admin sets, per partner, which of our own billing entities issues their
// invoice. (Invoices are no longer emailed; the entity is normally taken from
// the partner's organization tag.) Read by functions/api/partner/invoice.js
// at the moment an invoice is generated.
const BILLING_COMPANIES = ["ShuttleDirect", "Mozio"];

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });

  try {
    const body = await request.json().catch(() => ({}));
    const id = Number(body.id);
    if (!id) return Response.json({ error: "invalid_request" }, { status: 400 });

    const rawCompany = (body.billingCompany || "").toString().trim();
    const billingCompany = rawCompany && BILLING_COMPANIES.indexOf(rawCompany) !== -1 ? rawCompany : null;
    if (rawCompany && billingCompany === null) return Response.json({ error: "invalid_billing_company" }, { status: 400 });

    await env.DB.prepare("UPDATE partners SET billing_company = ? WHERE id = ?")
      .bind(billingCompany, id)
      .run();
    return Response.json({ ok: true, billingCompany });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
