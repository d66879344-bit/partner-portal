import { checkAdminSecret } from "../../_lib/auth.js";
import { startTrialIfNeeded } from "../../_lib/trial.js";
import { notifyText, orderCancelledMessage, lateCancelledMessage } from "../../_lib/whatsapp.js";
import { ensureCompletedColumn, nowIso } from "../../_lib/contact-lock.js";
import { ensureLateCancelColumn } from "../../_lib/late-cancel.js";

const VALID = ["offered", "accepted", "declined", "completed", "cancelled"];

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });

  try {
    const body = await request.json().catch(() => ({}));
    const id = Number(body.id);
    if (!id) return Response.json({ error: "invalid_request" }, { status: 400 });

    const order = await env.DB.prepare("SELECT id, partner_id, status, order_number FROM orders WHERE id = ?").bind(id).first();
    if (!order) return Response.json({ error: "not_found" }, { status: 404 });

    // "Cancel & count as completed": the customer cancelled shortly before pickup but the
    // partner is still paid. Only an order the partner has accepted can be treated this way.
    // It becomes a normal completed order carrying the late_cancel marker.
    if (body.lateCancel) {
      if (order.status !== "accepted") return Response.json({ error: "not_accepted" }, { status: 409 });
      await ensureCompletedColumn(env.DB);
      if (!(await ensureLateCancelColumn(env.DB))) return Response.json({ error: "server_error" }, { status: 500 });
      await env.DB.prepare("UPDATE orders SET status = 'completed', late_cancel = 1, completed_at = ? WHERE id = ?")
        .bind(nowIso(), id).run();
      await startTrialIfNeeded(env, order.partner_id);
      notifyText(context, order.partner_id, lateCancelledMessage(order.order_number || order.id));
      return Response.json({ ok: true });
    }

    // "Reopen order": a completed order (for example one the partner marked as done by mistake)
    // goes back to "accepted" so the partner can work on it again. The trip progress is reset
    // (otherwise a leftover "dropped off" stage would leave the partner stuck), the completion
    // time is cleared and a late-cancellation marker is removed. Driver, vehicle and all order
    // data stay as they are. The trial period and WhatsApp are deliberately not touched.
    if (body.reopen) {
      if (order.status !== "completed") return Response.json({ error: "not_completed" }, { status: 409 });
      await ensureCompletedColumn(env.DB);
      await env.DB.prepare("UPDATE orders SET status = 'accepted', trip_stage = NULL, completed_at = NULL WHERE id = ?").bind(id).run();
      try { await env.DB.prepare("UPDATE orders SET late_cancel = 0 WHERE id = ? AND late_cancel = 1").bind(id).run(); } catch (e) {}
      // The driver link was switched off when the trip was completed. Switch the SAME link back on, so the
      // link the driver already has works again (a partner who asks for the link gets this one too).
      try { await env.DB.prepare("UPDATE orders SET driver_token_active = 1 WHERE id = ? AND driver_token IS NOT NULL").bind(id).run(); } catch (e) {}
      return Response.json({ ok: true });
    }

    // Status change (optional — the same endpoint also handles a driver/vehicle reassignment only).
    if (body.status !== undefined) {
      const status = (body.status || "").toString();
      if (VALID.indexOf(status) === -1) return Response.json({ error: "invalid_request" }, { status: 400 });
      await env.DB.prepare("UPDATE orders SET status = ? WHERE id = ?").bind(status, id).run();
      // Moving an order to another status removes the "late cancellation" marker.
      try { await env.DB.prepare("UPDATE orders SET late_cancel = 0 WHERE id = ? AND late_cancel = 1").bind(id).run(); } catch (e) {}
      if (status === "completed") await startTrialIfNeeded(env, order.partner_id);
      // WhatsApp: tell the partner's group when an order they could see is cancelled.
      if (status === "cancelled" && order.status !== "cancelled" && order.status !== "draft") {
        notifyText(context, order.partner_id, orderCancelledMessage(order.order_number || order.id));
      }
    }

    // Driver/vehicle reassignment (optional) — only from this order's own partner's fleet.
    if (body.driverId !== undefined) {
      let driverId = body.driverId ? Number(body.driverId) : null;
      if (driverId) {
        const d = await env.DB.prepare("SELECT id FROM drivers WHERE id = ? AND partner_id = ?").bind(driverId, order.partner_id).first();
        if (!d) driverId = null;
      }
      await env.DB.prepare("UPDATE orders SET driver_id = ? WHERE id = ?").bind(driverId, id).run();
    }
    if (body.vehicleId !== undefined) {
      let vehicleId = body.vehicleId ? Number(body.vehicleId) : null;
      if (vehicleId) {
        const v = await env.DB.prepare("SELECT id FROM vehicles WHERE id = ? AND partner_id = ?").bind(vehicleId, order.partner_id).first();
        if (!v) vehicleId = null;
      }
      await env.DB.prepare("UPDATE orders SET vehicle_id = ? WHERE id = ?").bind(vehicleId, id).run();
    }

    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
