import { checkAdminSecret } from "../../_lib/auth.js";
import { buildInvoiceDoc } from "../../_lib/invoice-doc.js";

// Admin: the same invoice document the partner downloads (for the PDF button
// in the partner's detail view). GET ?partnerId=123
export async function onRequestGet(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });

  const partnerId = Number(new URL(request.url).searchParams.get("partnerId"));
  if (!partnerId) return Response.json({ error: "invalid_id" }, { status: 400 });

  const invoice = await env.DB.prepare(
    "SELECT * FROM invoices WHERE partner_id = ? ORDER BY id DESC LIMIT 1"
  ).bind(partnerId).first();
  if (!invoice) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json({ ok: true, doc: await buildInvoiceDoc(env.DB, partnerId, invoice) });
}
