import { getPartnerId } from "../../_lib/auth.js";
import { notifySheet } from "../../_lib/sheet-sync.js";
import { computeTrial, trialCol } from "../../_lib/trial.js";
import { isSpecialRide } from "../../_lib/special-ride.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const partnerId = await getPartnerId(request, env);
  if (!partnerId) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });

  try {
    const body = await request.json().catch(() => ({}));
    const id = Number(body.id);
    const action = (body.action || "").toString();
    if (!id || (action !== "accept" && action !== "decline")) {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }

    const order = await env.DB.prepare("SELECT id, partner_id, status FROM orders WHERE id = ?").bind(id).first();
    if (!order || order.partner_id !== partnerId) {
      return Response.json({ error: "not_found" }, { status: 404 });
    }
    if (order.status !== "offered") {
      return Response.json({ error: "already_responded", status: order.status }, { status: 409 });
    }

    // From the very first order until the 30-day trial is over a partner can't decline; they ask for a change instead
    // (/api/partner/order-request). Enforced here, not only by hiding the button.
    if (action === "decline") {
      const partner = await env.DB.prepare("SELECT trial_started_at, trial_simulate_ended" + (await trialCol(env)) + " FROM partners WHERE id = ?").bind(partnerId).first();
      const trial = computeTrial(partner);
      if (!trial.ended) return Response.json({ error: "decline_not_allowed_in_trial" }, { status: 403 });
    }

    // Special ride: accepting needs a driver AND a vehicle, both from this partner's own fleet. Enforced here,
    // not only by disabling the button. They are saved together with the acceptance.
    let specialDriverId = null, specialVehicleId = null;
    if (action === "accept" && (await isSpecialRide(env.DB, id))) {
      specialDriverId = body.driverId ? Number(body.driverId) : 0;
      specialVehicleId = body.vehicleId ? Number(body.vehicleId) : 0;
      if (!specialDriverId || !specialVehicleId) return Response.json({ error: "special_needs_driver_vehicle" }, { status: 400 });
      const d = await env.DB.prepare("SELECT id FROM drivers WHERE id = ? AND partner_id = ?").bind(specialDriverId, partnerId).first();
      if (!d) return Response.json({ error: "invalid_driver" }, { status: 400 });
      const v = await env.DB.prepare("SELECT id FROM vehicles WHERE id = ? AND partner_id = ?").bind(specialVehicleId, partnerId).first();
      if (!v) return Response.json({ error: "invalid_vehicle" }, { status: 400 });
    }

    const newStatus = action === "accept" ? "accepted" : "declined";
    if (specialDriverId) {
      await env.DB.prepare("UPDATE orders SET status = ?, responded_at = datetime('now'), driver_id = ?, vehicle_id = ? WHERE id = ?")
        .bind(newStatus, specialDriverId, specialVehicleId, id).run();
    } else {
      await env.DB.prepare("UPDATE orders SET status = ?, responded_at = datetime('now') WHERE id = ?")
        .bind(newStatus, id).run();
    }

    // First accepted order of this partner -> highlight their row in the Google Sheet.
    if (newStatus === "accepted") {
      try {
        const earlier = await env.DB.prepare(
          "SELECT COUNT(*) AS n FROM orders WHERE partner_id = ? AND id != ? AND status IN ('accepted','completed','no_show')"
        ).bind(partnerId, id).first();
        if (!earlier || !earlier.n) {
          const me = await env.DB.prepare("SELECT email, company_name FROM partners WHERE id = ?").bind(partnerId).first();
          if (me && me.email) notifySheet(context, "first_trip", me.email, me.company_name);
        }
      } catch (e) { /* sheet sync must never break accepting */ }
    }

    return Response.json({ ok: true, status: newStatus });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
