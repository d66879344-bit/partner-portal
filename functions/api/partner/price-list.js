import { getPartnerId } from "../../_lib/auth.js";

// The partner's own price list (one file). Stored exactly like the one the
// admin uploads from the partner card (functions/api/admin/price-list-upload.js):
// a `documents` row with owner_type='price_list', owner_id=NULL,
// field='price_list'. That way the admin partner card, the Create Order
// price-list link (functions/api/admin/partners.js) and the download
// endpoints keep working unchanged. A new upload replaces the old row (the old
// R2 object stays in place, harmless). Partner uploads are marked with
// note='partner' so the admin card can tell who uploaded it; they are stored
// as 'approved' so they never show up in the admin's "to review" queue.
//
//   GET  /api/partner/price-list  -> { ok, priceList: { id, filename, uploadedAt, byPartner } | null }
//   POST /api/partner/price-list  (multipart: file)

const ALLOWED = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "image/jpeg": "jpg",
  "image/png": "png",
};
// Some browsers/phones send an empty or generic type for Office files; fall back to the extension.
const BY_EXT = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};
const MAX_BYTES = 20 * 1024 * 1024;

export async function onRequestGet(context) {
  const { request, env } = context;
  const partnerId = await getPartnerId(request, env);
  if (!partnerId) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });

  const row = await env.DB.prepare(
    "SELECT id, filename, uploaded_at, note FROM documents WHERE partner_id = ? AND owner_type = 'price_list' AND owner_id IS NULL ORDER BY id DESC LIMIT 1"
  ).bind(partnerId).first();
  return Response.json({
    ok: true,
    priceList: row
      ? { id: row.id, filename: row.filename, uploadedAt: row.uploaded_at, byPartner: row.note === "partner" }
      : null,
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const partnerId = await getPartnerId(request, env);
  if (!partnerId) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  if (!env.BUCKET) return Response.json({ error: "storage_not_configured" }, { status: 500 });

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return Response.json({ error: "file_required" }, { status: 400 });
    if (file.size > MAX_BYTES) return Response.json({ error: "file_too_large" }, { status: 400 });

    const nameExt = ((file.name || "").split(".").pop() || "").toLowerCase();
    let type = file.type;
    if (!ALLOWED[type]) type = BY_EXT[nameExt] || "";
    const ext = ALLOWED[type];
    if (!ext) return Response.json({ error: "invalid_type" }, { status: 400 });

    // Put the new file first, then swap the rows, so a failed upload never
    // leaves the partner without a price list.
    const objectKey = "partners/" + partnerId + "/price-list-x-price_list-" + Date.now() + "." + ext;
    await env.BUCKET.put(objectKey, file, { httpMetadata: { contentType: type } });

    await env.DB.prepare("DELETE FROM documents WHERE partner_id = ? AND owner_type = 'price_list'").bind(partnerId).run();
    const r = await env.DB.prepare(
      `INSERT INTO documents (partner_id, owner_type, owner_id, field, label, filename, file_key, content_type, size, status, note)
       VALUES (?, 'price_list', NULL, 'price_list', ?, ?, ?, ?, ?, 'approved', 'partner')`
    ).bind(partnerId, "Price list (uploaded by partner, " + new Date().toISOString().slice(0, 10) + ")", file.name || "price list", objectKey, type, file.size).run();

    return Response.json({ ok: true, id: r.meta.last_row_id });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
