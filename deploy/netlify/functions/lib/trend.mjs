/* Who is being picked up and dropped elsewhere (2026-12-14). Pure; imports
   nothing (tests/trend.test.js).

   ESPN's fantasy player list carries each player's % rostered across ESPN
   leagues (`ownership.percentOwned`) and ESPN's own change figure
   (`percentChange`). No site publishes raw add/drop counts except Sleeper, whose
   trending endpoint gives adds and drops over a lookback window. So:

   - ownFrom(list)        ESPN list -> { espnId: {p, c} }
   - noteOwn(log, day, o) keeps one snapshot of p per league night, last KEEP
   - ownTrend(log, day)   { espnId: {d1, d7, span} }: our own 1- and 7-night
                          change in % rostered, from the snapshots
   - sleeperFrom(add, drop, names, nameKey)  { nameKey: {a, d} }

   Yahoo needs an OAuth app and is not read. */

export const KEEP = 35;
const r1 = (x) => Math.round(x * 10) / 10;
const num = (x) => typeof x === "number" && isFinite(x);

/* Two shapes: the bare players list ([{id, ownership}]) and the kona view
   ({players: [{id, player: {ownership}}]}). */
export function ownFrom(list) {
  const arr = Array.isArray(list) ? list : (list && Array.isArray(list.players) ? list.players : []);
  const out = {};
  for (const x of arr) {
    if (!x) continue;
    const pl = x.player && typeof x.player === "object" ? x.player : x;
    const o = pl.ownership || x.ownership;
    const id = x.id != null ? x.id : pl.id;
    if (id == null || !o || !num(o.percentOwned)) continue;
    out[String(id)] = { p: r1(o.percentOwned), c: num(o.percentChange) ? r1(o.percentChange) : null };
  }
  return out;
}

/* Today's snapshot replaces any earlier one for the same night. Players under
   0.1% are left out: thousands of zeroes are noise. */
export function noteOwn(log, day, own, keep = KEEP) {
  const days = { ...((log && log.days) || {}) };
  const snap = {};
  for (const [id, o] of Object.entries(own || {})) if (o && num(o.p) && o.p >= 0.1) snap[id] = o.p;
  if (Object.keys(snap).length) days[day] = snap;
  const ks = Object.keys(days).sort();
  while (ks.length > keep) delete days[ks.shift()];
  return { days };
}

const dayMs = (d) => Date.parse(d + "T12:00:00Z");
/* The newest snapshot at least `back` nights before `day`. */
function before(days, day, back) {
  const t = dayMs(day) - back * 864e5 + 36e5;
  const ks = Object.keys(days).filter((k) => dayMs(k) <= t).sort();
  return ks.length ? ks[ks.length - 1] : null;
}
export function ownTrend(log, day) {
  const days = (log && log.days) || {};
  const now = days[day];
  if (!now) return {};
  const k1 = before(days, day, 1), k7 = before(days, day, 7);
  /* Under a week of history, d7 runs from the oldest snapshot and `span` says so. */
  const ks = Object.keys(days).sort();
  const k7b = k7 || (ks[0] !== day ? ks[0] : null);
  const span = k7b ? Math.round((dayMs(day) - dayMs(k7b)) / 864e5) : 0;
  const out = {};
  for (const [id, p] of Object.entries(now)) {
    const a = k1 ? days[k1][id] : undefined, b = k7b ? days[k7b][id] : undefined;
    out[id] = {
      d1: k1 ? r1(p - (a || 0)) : null,
      d7: k7b ? r1(p - (b || 0)) : null,
      span,
    };
  }
  return out;
}

/* Sleeper: trending arrays are [{player_id, count}], names from its player
   dump ({id: {full_name | first_name, last_name}}). Keyed by nameKey so the
   page matches them like everything else. */
export function sleeperName(p) {
  if (!p) return "";
  return p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ");
}
export function sleeperFrom(add, drop, names, nameKey) {
  const out = {};
  const put = (arr, f) => {
    for (const x of Array.isArray(arr) ? arr : []) {
      const n = x && names && names[String(x.player_id)];
      if (!n || !num(x.count)) continue;
      const k = nameKey(n);
      (out[k] = out[k] || { a: 0, d: 0 })[f] += x.count;
    }
  };
  put(add, "a"); put(drop, "d");
  return out;
}
