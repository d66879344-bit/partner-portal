import { checkAdminSecret } from "../../_lib/auth.js";
import { ensureAgreementTables } from "../../_lib/agreements.js";
import { trialCol } from "../../_lib/trial.js";

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });

  // `organization` and the billing/trial-simulate columns are newer (see
  // migration-partner-organization.sql / migration-invoicing-referrals-contract.sql)
  // — fall back to the query without them if they haven't been migrated on
  // this database yet, so a pending migration degrades gracefully rather
  // than breaking the whole partners list.
  const tdCol = await trialCol(env);
  let results;
  try {
    ({ results } = await env.DB.prepare(
      `SELECT id, email, company_name, contact_name, phone, country, country_name, service_city, status, created_at, activated_at, trial_started_at, organization, account_id, billing_company, billing_email, trial_simulate_ended${tdCol}
       FROM partners ORDER BY created_at DESC`
    ).all());
  } catch (e) {
    try {
      ({ results } = await env.DB.prepare(
        `SELECT id, email, company_name, contact_name, phone, country, country_name, service_city, status, created_at, activated_at, trial_started_at, organization
         FROM partners ORDER BY created_at DESC`
      ).all());
    } catch (e2) {
      ({ results } = await env.DB.prepare(
        `SELECT id, email, company_name, contact_name, phone, country, country_name, service_city, status, created_at, activated_at, trial_started_at
         FROM partners ORDER BY created_at DESC`
      ).all());
    }
  }

  // Latest price-list document per partner, so the admin's Create Order form
  // can link straight to it without a separate request per partner. Best
  // effort: an older database without the price_list rows just yields an
  // empty map, and every partner's link is simply omitted.
  let priceListByPartner = {};
  try {
    const { results: priceListRows } = await env.DB.prepare(
      "SELECT partner_id, id, filename FROM documents WHERE owner_type = 'price_list' AND owner_id IS NULL ORDER BY uploaded_at DESC"
    ).all();
    (priceListRows || []).forEach((d) => {
      if (!priceListByPartner[d.partner_id]) priceListByPartner[d.partner_id] = { id: d.id, filename: d.filename };
    });
  } catch (e) {
    priceListByPartner = {};
  }

  // Documents waiting for the admin's review, per partner — drives the
  // "to review" flag in the admin. Order evidence and price lists don't count.
  // Best effort, like the price-list lookup above.
  let pendingDocsByPartner = {};
  try {
    const { results: pendingRows } = await env.DB.prepare(
      `SELECT partner_id, COUNT(*) AS c FROM documents
       WHERE status = 'pending' AND owner_type IN ('company', 'vehicle', 'driver', 'contract', 'other')
       GROUP BY partner_id`
    ).all();
    (pendingRows || []).forEach((r) => { pendingDocsByPartner[r.partner_id] = Number(r.c) || 0; });
  } catch (e) {
    pendingDocsByPartner = {};
  }

  // Working-agreement state per partner ("waiting" / "accepted"), for the Contract column. Best effort.
  let agreementByPartner = {};
  try {
    if (await ensureAgreementTables(env.DB)) {
      const { results: agRows } = await env.DB.prepare(
        `SELECT pa.partner_id, pa.accepted_at, pa.accepted_name, a.name AS current_name
         FROM partner_agreements pa LEFT JOIN agreements a ON a.id = pa.agreement_id`
      ).all();
      (agRows || []).forEach((r) => {
        agreementByPartner[r.partner_id] = { state: r.accepted_at ? "accepted" : "waiting", acceptedAt: r.accepted_at || null, name: r.accepted_at ? (r.accepted_name || r.current_name || "") : (r.current_name || "") };
      });
    }
  } catch (e) {
    agreementByPartner = {};
  }

  // Partners the admin moved to the "Hidden" tab. Best effort: before anyone has been hidden the column does
  // not exist yet, and every partner simply stays in the common list.
  let hiddenByPartner = {};
  try {
    const { results: hiddenRows } = await env.DB.prepare("SELECT id, hidden_at FROM partners WHERE hidden_at IS NOT NULL").all();
    (hiddenRows || []).forEach((r) => { hiddenByPartner[r.id] = r.hidden_at; });
  } catch (e) {
    hiddenByPartner = {};
  }

  // Who referred each partner (registered through a ?ref= link). Best effort: on a database without the
  // column the map stays empty and nothing is shown.
  let referredByPartner = {};
  try {
    const { results: refRows } = await env.DB.prepare(
      `SELECT p.id AS pid, r.id AS rid, r.company_name AS rname, r.account_id AS raccount
       FROM partners p JOIN partners r ON r.id = p.referred_by_partner_id`
    ).all();
    (refRows || []).forEach((r) => { referredByPartner[r.pid] = { id: r.rid, companyName: r.rname || "", accountId: r.raccount || null }; });
  } catch (e) {
    referredByPartner = {};
  }

  // The team's own notes and order of the list. Best effort: until someone has written a note or
  // moved a partner these columns do not exist, and the list simply keeps its default order.
  let extrasByPartner = {};
  try {
    const { results: extraRows } = await env.DB.prepare(
      "SELECT id, private_notes, private_notes_at, sort_order FROM partners WHERE (private_notes IS NOT NULL AND private_notes != '') OR sort_order IS NOT NULL"
    ).all();
    (extraRows || []).forEach((r) => { extrasByPartner[r.id] = r; });
  } catch (e) {
    try {
      const { results: sortRows } = await env.DB.prepare("SELECT id, sort_order FROM partners WHERE sort_order IS NOT NULL").all();
      (sortRows || []).forEach((r) => { extrasByPartner[r.id] = r; });
    } catch (e2) {
      try {
        const { results: noteRows } = await env.DB.prepare(
          "SELECT id, private_notes, private_notes_at FROM partners WHERE private_notes IS NOT NULL AND private_notes != ''"
        ).all();
        (noteRows || []).forEach((r) => { extrasByPartner[r.id] = r; });
      } catch (e3) {
        extrasByPartner = {};
      }
    }
  }

  const partners = (results || []).map((p) => ({
    id: p.id,
    referredBy: referredByPartner[p.id] || null,
    email: p.email,
    companyName: p.company_name,
    contactName: p.contact_name,
    phone: p.phone,
    country: p.country,
    countryName: p.country_name,
    serviceCity: p.service_city,
    status: p.status,
    createdAt: p.created_at,
    activatedAt: p.activated_at,
    trialStartedAt: p.trial_started_at || null,
    organization: p.organization || null,
    accountId: p.account_id || null,
    billingCompany: p.billing_company || null,
    billingEmail: p.billing_email || null,
    trialSimulateEnded: Number(p.trial_simulate_ended) === 1,
    trialDays: p.trial_days || null,
    pendingDocs: pendingDocsByPartner[p.id] || 0,
    hiddenAt: hiddenByPartner[p.id] || null,
    notes: (extrasByPartner[p.id] && extrasByPartner[p.id].private_notes) || "",
    notesAt: (extrasByPartner[p.id] && extrasByPartner[p.id].private_notes_at) || null,
    sortOrder: extrasByPartner[p.id] && extrasByPartner[p.id].sort_order != null ? Number(extrasByPartner[p.id].sort_order) : null,
    agreement: agreementByPartner[p.id] || null,
    priceListDocId: (priceListByPartner[p.id] && priceListByPartner[p.id].id) || null,
    priceListFilename: (priceListByPartner[p.id] && priceListByPartner[p.id].filename) || null,
  }));

  return Response.json({ ok: true, partners });
}
