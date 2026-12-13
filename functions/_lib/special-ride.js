// "Special ride": an order the admin marks as needing a named driver and a named vehicle.
// The partner can only accept it after choosing one of THEIR OWN drivers and one of THEIR OWN
// vehicles (from the Fleet tab), and afterwards may swap them for others but never clear them.
// It is stored as orders.special_ride (0/1). The column is added lazily the first time it is
// needed, so no manual migration is required.
let columnReady = false;
// Returns true when orders.special_ride exists (and can be used in queries).
export async function ensureSpecialColumn(db) {
  if (columnReady) return true;
  try {
    await db.prepare("ALTER TABLE orders ADD COLUMN special_ride INTEGER NOT NULL DEFAULT 0").run();
    columnReady = true;
    return true;
  } catch (e) {
    try {
      await db.prepare("SELECT special_ride FROM orders LIMIT 1").first();
      columnReady = true;
      return true;
    } catch (e2) {
      return false;
    }
  }
}

// True when the given order (by id) is a special ride. Never throws.
export async function isSpecialRide(db, orderId) {
  try {
    if (!(await ensureSpecialColumn(db))) return false;
    const r = await db.prepare("SELECT special_ride FROM orders WHERE id = ?").bind(orderId).first();
    return !!(r && Number(r.special_ride) === 1);
  } catch (e) {
    return false;
  }
}
