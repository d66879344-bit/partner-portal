import { getPartnerId } from "../../_lib/auth.js";
import { computeTrial, trialCol } from "../../_lib/trial.js";
import { entityKeyFor } from "../../_lib/billing-entities.js";
import { buildInvoiceDoc, shapeInvoice } from "../../_lib/invoice-doc.js";

function dateOnly(d) {
  return d.toISOString().slice(0, 10);
}

// GET  -> { trialEnded, invoice, doc }   (doc = everything needed to draw the PDF)
// POST { action: "generate" } -> creates the trial-period invoice.
// Invoices are never sent by email: the partner downloads the PDF, and the
// admin moves the status (generated -> accepted -> processing -> paid).
export async function onRequestGet(context) {
  const { request, env } = context;
  const partnerId = await getPartnerId(request, env);
  if (!partnerId) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });

  const partner = await env.DB.prepare(
    "SELECT trial_started_at, trial_simulate_ended" + (await trialCol(env)) + " FROM partners WHERE id = ?"
  ).bind(partnerId).first();
  const trial = computeTrial(partner);

  const invoice = await env.DB.prepare(
    "SELECT * FROM invoices WHERE partner_id = ? ORDER BY id DESC LIMIT 1"
  ).bind(partnerId).first();

  const doc = invoice ? await buildInvoiceDoc(env.DB, partnerId, invoice) : null;
  return Response.json({ ok: true, trialEnded: trial.ended, invoice: shapeInvoice(invoice), doc });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const partnerId = await getPartnerId(request, env);
  if (!partnerId) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });

  try {
    const body = await request.json().catch(() => ({}));
    const action = (body.action || "").toString();

    if (action === "generate") {
      let partner;
      try {
        partner = await env.DB.prepare(
          `SELECT account_id, trial_started_at, trial_simulate_ended${await trialCol(env)}, billing_company, organization,
                  pay_account_holder, pay_bank_name, pay_account_number, pay_swift, pay_currency
           FROM partners WHERE id = ?`
        ).bind(partnerId).first();
      } catch (e) {
        partner = await env.DB.prepare(
          `SELECT account_id, trial_started_at, trial_simulate_ended${await trialCol(env)}, billing_company,
                  pay_account_holder, pay_bank_name, pay_account_number, pay_swift, pay_currency
           FROM partners WHERE id = ?`
        ).bind(partnerId).first();
      }
      if (!partner) return Response.json({ error: "not_found" }, { status: 404 });

      const trial = computeTrial(partner);
      if (!trial.ended) return Response.json({ error: "trial_not_ended" }, { status: 400 });

      const existing = await env.DB.prepare("SELECT id FROM invoices WHERE partner_id = ?").bind(partnerId).first();
      if (existing) return Response.json({ error: "invoice_already_exists" }, { status: 409 });

      if (!partner.pay_account_holder || !partner.pay_bank_name || !partner.pay_account_number || !partner.pay_currency) {
        return Response.json({ error: "missing_payment_details" }, { status: 400 });
      }

      const periodStart = dateOnly(trial.start);
      const periodEnd = dateOnly(trial.end);
      const numPart = (partner.account_id || ("id" + String(partnerId).padStart(6, "0"))).replace(/^id/, "");
      const invoiceNumber = "INV-" + numPart;

      const r = await env.DB.prepare(
        `INSERT INTO invoices (partner_id, invoice_number, period_start, period_end, status,
                                billing_company, pay_account_holder, pay_bank_name,
                                pay_account_number, pay_swift, pay_currency)
         VALUES (?, ?, ?, ?, 'generated', ?, ?, ?, ?, ?, ?)`
      ).bind(
        partnerId, invoiceNumber, periodStart, periodEnd,
        entityKeyFor(partner),
        partner.pay_account_holder, partner.pay_bank_name,
        partner.pay_account_number, partner.pay_swift || null, partner.pay_currency
      ).run();

      const invoice = await env.DB.prepare("SELECT * FROM invoices WHERE id = ?").bind(r.meta.last_row_id).first();
      const doc = await buildInvoiceDoc(env.DB, partnerId, invoice);
      return Response.json({ ok: true, invoice: shapeInvoice(invoice), doc });
    }

    return Response.json({ error: "invalid_action" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: "server_error", message: String(e && e.message || e) }, { status: 500 });
  }
}
