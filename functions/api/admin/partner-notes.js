import { checkAdminSecret } from "../../_lib/auth.js";
import { ensureNotesColumns } from "../../_lib/partner-extras.js";

const MAX_LEN = 5000;

// Admin: save the team's private note about a partner. An empty text removes the note.
//   POST { id, notes }
export async function onRequestPost(context) {
  const { request, env } = context;
  if (!checkAdminSecret(request, env)) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!env.DB) return Response.json({ error: "database_not_configured" }, { status: 500 });
  try {
    const body = await request.json().catch(() => ({}));
    const id = Number(body.id);
    if (!id) return Response.json({ error: "invalid_request" }, { status: 400 });
    const text = String(body.notes == null ? "" : body.notes).replace(/\r\n/g, "\n").trim();
    if (text.length > MAX_LEN) return Response.json({ error: "too_long" }, { status: 400 });
    const exists = await env.DB.prepare("SELECT id FROM partners WHERE id = ?").bind(id).first();
    if (!exists) return Response.json({ error: "not_found" }, { status: 404 });
    if (!(await ensureNotesColumns(env.DB))) return Response.json({ error: "server_error" }, { status: 500 });
    if (text) {
      await env.DB.prepare("UPDATE partners SET private_notes = ?, private_notes_at = datetime('now') WHERE id = ?").bind(text, id).run();
    } else {
      await env.DB.prepare("UPDATE partners SET private_notes = NULL, private_notes_at = NULL WHERE id = ?").bind(id).run();
    }
    const r = await env.DB.prepare("SELECT private_notes, private_notes_at FROM partners WHERE id = ?").bind(id).first();
    return Response.json({ ok: true, notes: (r && r.private_notes) || "", notesAt: (r && r.private_notes_at) || null });
  } catch (e) {
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
