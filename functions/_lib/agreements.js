// Working agreements: named texts (a list of numbered points) the admin writes once and then
// asks a partner to read and confirm inside the portal, instead of uploading a PDF contract.
//
//   agreements          the texts themselves (name, a short introduction, JSON array of numbered points)
//   partner_agreements  one row per partner: which text was requested, when, and - once the
//                       partner confirmed - when, plus an exact copy of the wording they accepted
//   agreement_seeded    remembers which built-in starter texts were already added, so a text the
//                       admin deleted is never added again
//
// All three tables are created on first use, so no manual migration is needed.
import { AGREEMENT_SEED } from "./agreement-seed.js";

let ready = false;

export function nowSql() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

// Cleans a list of points: strings only, trimmed, empty ones dropped, sensible size limits.
export function normalizePoints(input) {
  const arr = Array.isArray(input) ? input : [];
  const out = [];
  for (const p of arr) {
    const t = (p == null ? "" : String(p)).replace(/\r\n/g, "\n").trim().slice(0, 4000);
    if (t) out.push(t);
    if (out.length >= 120) break;
  }
  return out;
}

export function cleanIntro(v) {
  return (v == null ? "" : String(v)).replace(/\r\n/g, "\n").trim().slice(0, 6000);
}

export function parsePoints(json) {
  try {
    const v = JSON.parse(json || "[]");
    return Array.isArray(v) ? v.map(String) : [];
  } catch (e) {
    return [];
  }
}

async function seedStarterTexts(db) {
  for (const s of AGREEMENT_SEED || []) {
    try {
      const done = await db.prepare("SELECT seed_key FROM agreement_seeded WHERE seed_key = ?").bind(s.key).first();
      if (done) continue;
      await db.prepare("INSERT INTO agreements (name, intro, points) VALUES (?, ?, ?)").bind(s.name, cleanIntro(s.intro), JSON.stringify(normalizePoints(s.points))).run();
      await db.prepare("INSERT INTO agreement_seeded (seed_key) VALUES (?)").bind(s.key).run();
    } catch (e) { /* a starter text that fails to add must never break the page */ }
  }
}

// Creates the tables (once) and adds the starter texts. Returns false if the database refuses.
export async function ensureAgreementTables(db) {
  if (ready) return true;
  try {
    await db.prepare(
      "CREATE TABLE IF NOT EXISTS agreements (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, intro TEXT NOT NULL DEFAULT '', points TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))"
    ).run();
    await db.prepare(
      "CREATE TABLE IF NOT EXISTS partner_agreements (partner_id INTEGER PRIMARY KEY, agreement_id INTEGER, requested_at TEXT, accepted_at TEXT, accepted_name TEXT, accepted_intro TEXT, accepted_points TEXT)"
    ).run();
    await db.prepare("CREATE TABLE IF NOT EXISTS agreement_seeded (seed_key TEXT PRIMARY KEY)").run();
  } catch (e) {
    return false;
  }
  await seedStarterTexts(db);
  ready = true;
  return true;
}

// The agreement state of one partner, as the admin sees it. null = nothing requested.
export async function getPartnerAgreement(db, partnerId) {
  try {
    if (!(await ensureAgreementTables(db))) return null;
    const r = await db.prepare(
      `SELECT pa.agreement_id, pa.requested_at, pa.accepted_at, pa.accepted_name, pa.accepted_intro, pa.accepted_points, a.name AS current_name
       FROM partner_agreements pa LEFT JOIN agreements a ON a.id = pa.agreement_id WHERE pa.partner_id = ?`
    ).bind(partnerId).first();
    if (!r) return null;
    return {
      state: r.accepted_at ? "accepted" : "waiting",
      agreementId: r.agreement_id || null,
      name: r.accepted_at ? (r.accepted_name || r.current_name || "") : (r.current_name || ""),
      requestedAt: r.requested_at || null,
      acceptedAt: r.accepted_at || null,
      acceptedIntro: r.accepted_at ? (r.accepted_intro || "") : null,
      acceptedPoints: r.accepted_at ? parsePoints(r.accepted_points) : null,
    };
  } catch (e) {
    return null;
  }
}
