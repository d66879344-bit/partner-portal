import { ensureLateCancelColumn } from "./late-cancel.js";
import { entityByKey, entityKeyFor } from "./billing-entities.js";

export const INVOICE_STATUSES = ["generated", "accepted", "processing", "paid"];

// Older rows may still carry the previous email-era statuses.
export function normStatus(s) {
  if (s === "sent") return "generated";
  if (s === "received") return "accepted";
  return INVOICE_STATUSES.indexOf(s) === -1 ? "generated" : s;
}

export function shapeInvoice(inv) {
  if (!inv) return null;
  return {
    id: inv.id,
    invoiceNumber: inv.invoice_number,
    periodStart: inv.period_start,
    periodEnd: inv.period_end,
    status: normStatus(inv.status),
    billingCompany: inv.billing_company,
    payAccountHolder: inv.pay_account_holder,
    payBankName: inv.pay_bank_name,
    payAccountNumber: inv.pay_account_number,
    paySwift: inv.pay_swift,
    payCurrency: inv.pay_currency,
    generatedAt: inv.generated_at,
    statusUpdatedAt: inv.status_updated_at || null,
  };
}

// Everything needed to draw the invoice document (PDF / on-screen view):
// issuer requisites, the partner's own details, and the partner's completed
// trips inside the invoice period.
export async function buildInvoiceDoc(db, partnerId, invoiceRow) {
  const inv = shapeInvoice(invoiceRow);
  if (!inv) return null;

  let partner = null;
  try {
    partner = await db.prepare(
      "SELECT company_name, account_id, email, phone, service_city, country, country_name, organization, billing_company FROM partners WHERE id = ?"
    ).bind(partnerId).first();
  } catch (e) {
    partner = await db.prepare(
      "SELECT company_name, account_id, email, phone, service_city, country, country_name, billing_company FROM partners WHERE id = ?"
    ).bind(partnerId).first();
  }
  partner = partner || {};

  const entity = entityByKey(entityKeyFor({ organization: partner.organization, billing_company: inv.billingCompany || partner.billing_company }));

  const lateCancelOk = await ensureLateCancelColumn(db);
  const { results } = await db.prepare(
    `SELECT order_date, pickup, dropoff, vehicle_type, price, currency${lateCancelOk ? ", late_cancel" : ""} FROM orders
     WHERE partner_id = ? AND status = 'completed' AND order_date >= ? AND order_date <= ?
     ORDER BY order_date ASC, id ASC`
  ).bind(partnerId, inv.periodStart, inv.periodEnd).all();

  const trips = (results || []).map((o) => ({
    date: o.order_date,
    pickup: o.pickup || "",
    dropoff: o.dropoff || "",
    vehicle: o.vehicle_type || "",
    price: o.price ? Number(o.price) : null,
    currency: o.currency || inv.payCurrency || "",
    lateCancel: !!o.late_cancel,
  }));

  return {
    invoice: inv,
    issuer: { name: entity.name, brand: entity.brand, legal: entity.legal, lines: entity.lines, logo: entity.logo || null },
    supplier: {
      companyName: partner.company_name || "",
      accountId: partner.account_id || "",
      location: [partner.service_city, partner.country_name || partner.country].filter(Boolean).join(", "),
      email: partner.email || "",
      phone: partner.phone || "",
    },
    trips,
  };
}
