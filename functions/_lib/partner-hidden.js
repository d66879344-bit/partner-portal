// "Hidden" partners: the admin can move a partner out of the common list without blocking or deleting
// them (partners.hidden_at = when it happened, NULL = in the common list). The partner's own access is
// not affected. The column is added lazily the first time someone is hidden, so no manual migration is needed.
let columnReady = false;
// Returns true when partners.hidden_at exists.
export async function ensureHiddenColumn(db) {
  if (columnReady) return true;
  try {
    await db.prepare("ALTER TABLE partners ADD COLUMN hidden_at TEXT").run();
    columnReady = true;
    return true;
  } catch (e) {
    try {
      await db.prepare("SELECT hidden_at FROM partners LIMIT 1").first();
      columnReady = true;
      return true;
    } catch (e2) {
      return false;
    }
  }
}
