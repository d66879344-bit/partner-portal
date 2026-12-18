// Admin-only extras on the partners table, added lazily (no manual migration):
//   private_notes / private_notes_at  – the team's own note about a partner (never shown to the partner)
//   sort_order                        – the team's own order of the partners list (lower = higher up)
async function addColumn(db, col, type) {
  try {
    await db.prepare("ALTER TABLE partners ADD COLUMN " + col + " " + type).run();
    return true;
  } catch (e) {
    try {
      await db.prepare("SELECT " + col + " FROM partners LIMIT 1").first();
      return true;
    } catch (e2) {
      return false;
    }
  }
}
let notesReady = false;
let sortReady = false;
// Returns true when partners.private_notes and partners.private_notes_at exist.
export async function ensureNotesColumns(db) {
  if (notesReady) return true;
  const a = await addColumn(db, "private_notes", "TEXT");
  const b = await addColumn(db, "private_notes_at", "TEXT");
  notesReady = a && b;
  return notesReady;
}
// Returns true when partners.sort_order exists.
export async function ensureSortColumn(db) {
  if (sortReady) return true;
  sortReady = await addColumn(db, "sort_order", "INTEGER");
  return sortReady;
}
