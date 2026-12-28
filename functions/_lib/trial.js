// Starts a partner's trial the first time (and only the first time)
// one of their orders reaches status 'completed'. Safe to call on every
// completion — the WHERE guard makes it a no-op once the column is set.
export async function startTrialIfNeeded(env, partnerId) {
  await env.DB.prepare(
    "UPDATE partners SET trial_started_at = datetime('now') WHERE id = ? AND trial_started_at IS NULL"
  ).bind(partnerId).run();
}

const TRIAL_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

// A partner's own trial length (partners.trial_days, set by the admin), or the
// standard 30 days when none is set or the value is out of range.
export function trialDaysOf(partnerRow) {
  const n = Math.round(Number(partnerRow && partnerRow.trial_days));
  return n >= 1 && n <= 365 ? n : TRIAL_DAYS;
}

// Makes sure partners.trial_days exists (adds it on first use, nothing to run by
// hand). Resolves to true when the column is there; endpoints add it to their
// SELECT only then, so a failed migration can never break them.
let trialDaysReady = null;
export async function ensureTrialDays(env) {
  if (trialDaysReady) return trialDaysReady;
  const p = (async () => {
    try {
      const info = await env.DB.prepare("PRAGMA table_info(partners)").all();
      const has = ((info && info.results) || []).some((c) => c.name === "trial_days");
      if (!has) await env.DB.prepare("ALTER TABLE partners ADD COLUMN trial_days INTEGER").run();
      return true;
    } catch (e) {
      return false;
    }
  })();
  const ok = await p;
  trialDaysReady = ok ? p : null;
  return ok;
}
export async function trialCol(env) {
  return (await ensureTrialDays(env)) ? ", trial_days" : "";
}

function utcDateOnly(d) {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

// Same calendar-day-UTC math as assets/trial.js's TrialInfo.compute(), plus
// the testing-only trial_simulate_ended override. Returns { ended, start, end }
// — start/end are Date objects, or null if the trial hasn't started yet.
export function computeTrial(partnerRow) {
  if (!partnerRow || !partnerRow.trial_started_at) {
    return { ended: false, start: null, end: null };
  }
  const start = new Date(String(partnerRow.trial_started_at).replace(" ", "T") + "Z");
  const startDay = utcDateOnly(start);
  const total = trialDaysOf(partnerRow);
  const end = new Date(startDay + total * DAY_MS);
  if (Number(partnerRow.trial_simulate_ended) === 1) {
    return { ended: true, start, end };
  }
  const nowDay = utcDateOnly(new Date());
  const elapsedDays = Math.round((nowDay - startDay) / DAY_MS);
  return { ended: elapsedDays >= total, start, end };
}
