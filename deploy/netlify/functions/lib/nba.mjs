/* Who plays for which NBA club, today, from ESPN's team rosters.

   The page used to get that from NBATM, a table transcribed last season. It
   goes stale with every trade and signing, and it has never heard of a rookie,
   so a player who moved clubs locked at his OLD club's tip-off and a rookie
   never locked at all. This replaces it as the first source; NBATM stays as the
   fallback for anyone ESPN does not list (a two-way player between call-ups,
   say).

     teams   https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams
     roster  https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/<id>/roster

   31 small requests. Stored under `nbaplayers`:
     { at, teams: 30, players: { <espnId>: { n, t, pos } } }
   `t` is ESPN's code (GS, NY, SA, UTAH, WSH, NO) — the same codes the tip-off
   feed uses, so a player's club and tonight's schedule always agree. */

import { injNight, noteInjuries } from "./injlog.mjs";
import { ownFrom, noteOwn, ownTrend, sleeperFrom, sleeperName } from "./trend.mjs";

export const TEAMS = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams";

/* A name reduced to letters only, accents and suffixes gone: "V. J. Edgecombe"
   and "VJ Edgecombe", "Nikola Jokić" and "Nikola Jokic", "Wendell Carter Jr."
   and "Wendell Carter" all meet. The page has the same function; keep them
   identical. Spelling differences beyond that ("Poetl") are canon()'s job. */
export function nameKey(n) {
  return String(n || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+(jr|sr|ii|iii|iv)$/, "").replace(/\s+/g, "");
}

/* Our spelling → ESPN's, for the names nameKey() cannot fold together because
   they are different words, not different punctuation. Found by checking every
   rated player against ESPN's rosters (2026-10-08). The page carries the same
   table (ESPNNAME); keep them identical. */
export const ESPNNAME = {
  "Ron Holland": "Ronald Holland II",
  "Mouhamadou Gueye": "Mouhamed Gueye",
};

export function teamsFrom(json) {
  const list = (((json || {}).sports || [])[0] || {}).leagues || [];
  return ((list[0] || {}).teams || []).map((x) => x.team).filter(Boolean)
    .map((t) => ({ id: String(t.id), code: t.abbreviation }));
}

/* A player's current injury from ESPN's roster entry, or null when he is
   healthy. ESPN carries `injuries` on each athlete: the newest first, with a
   status ("Out", "Day-To-Day", …) and, usually, details (type, location,
   expected return). Kept small — it rides every page load in `nbaplayers`. */
export function injuryFrom(a) {
  const i = (a && Array.isArray(a.injuries) && a.injuries[0]) || null;
  if (!i) return null;
  const s = String(i.status || (i.type && (i.type.description || i.type.name)) || "").trim();
  if (!s || /^active$/i.test(s)) return null;
  const d = i.details || {};
  const what = [d.type, d.location && d.location !== d.type ? d.location : "", d.detail]
    .filter(Boolean).join(" ").trim() || String(i.shortComment || "").trim();
  const out = { s: s.slice(0, 30) };
  if (what) out.d = what.slice(0, 80);
  if (d.returnDate) out.r = String(d.returnDate).slice(0, 10);
  if (i.date) out.at = String(i.date).slice(0, 10);
  return out;
}

/* ESPN's league-wide injury report (2026-11-13). The roster feed above carries
   only a status and a date; this one carries what the injury is ("Left
   hamstring strain"), an expected return date, and the latest news line
   (RotoWire's, via ESPN). Pure: json -> {espnId: inj}. The athlete has no id
   field here, so it is read from his player-card link or headshot URL. */
export const INJURIES = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries";
export function athleteIdOf(a) {
  const hrefs = [(a && a.headshot && a.headshot.href) || ""]
    .concat(((a && a.links) || []).map((l) => (l && l.href) || ""));
  for (const h of hrefs) {
    const m = /\/id\/(\d+)/.exec(h) || /\/players\/full\/(\d+)\.png/.exec(h);
    if (m) return m[1];
  }
  return null;
}
export function injuriesFrom(json) {
  const out = {};
  for (const team of (json && Array.isArray(json.injuries) && json.injuries) || []) {
    for (const i of (team && team.injuries) || []) {
      const id = athleteIdOf(i && i.athlete);
      if (!id || out[id]) continue;               // newest first: keep the first
      const s = String(i.status || "").trim();
      if (!s || /^active$/i.test(s)) continue;
      const d = i.details || {};
      const what = [d.side, d.type, d.detail].filter(Boolean).join(" ").trim();
      const inj = { s: s.slice(0, 30) };
      if (what) inj.d = what.slice(0, 80);
      if (d.returnDate) inj.r = String(d.returnDate).slice(0, 10);
      if (i.date) inj.at = String(i.date).slice(0, 10);
      const note = String(i.shortComment || "").trim();
      if (note) inj.note = note.slice(0, 300);
      out[id] = inj;
    }
  }
  return out;
}

/* The games a club has left (2026-11-25): its schedule feed, every regular-season
   game not yet completed, as the league-time date it tips on (a 10 PM Eastern game
   is the next day in UTC). Postponed or cancelled games are left out until they
   get a new date. Pure: json -> ["2026-11-26", ...], sorted. The page sums these
   over a club's active players for "games left" against the cap. */
export function leftFrom(json, tz = "America/New_York") {
  const day = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  const out = [];
  for (const e of (json && json.events) || []) {
    const st = ((((e.competitions || [])[0] || {}).status || {}).type) || {};
    const ty = String((e.seasonType && e.seasonType.id) || "2");
    if (st.completed || ty !== "2" || !e.date) continue;
    if (/POSTPONED|CANCELED|CANCELLED|SUSPENDED/i.test(String(st.name || ""))) continue;
    out.push(day(e.date));
  }
  return out.sort();
}

export function rosterFrom(json, code) {
  const out = {};
  for (const a of (json && json.athletes) || []) {
    if (!a || !a.id) continue;
    out[String(a.id)] = { n: a.displayName || a.fullName || "", t: code,
      pos: (a.position && a.position.abbreviation) || "" };
    const inj = injuryFrom(a);
    if (inj) out[String(a.id)].inj = inj;
  }
  return out;
}

/* Fantasy position eligibility: ESPN's own fantasy game's player list, public and
   keyless. `eligibleSlots` are ESPN's lineup-slot ids; only the single-position
   ones are read (0 PG, 1 SG, 2 SF, 3 PF, 4 C, 5 G, 6 F) — the combo slots
   (7 SG/SF, 8 G/F, 9 PF/C, 10 F/C) would make a pure centre forward-eligible
   through "F/C". The season is the year it ENDS: 2026-27 is 2027. */
export const FANTASY = (yr) =>
  `https://lm-api-reads.fantasy.espn.com/apis/v3/games/fba/seasons/${yr}/players?view=players_wl`;
export const fantasyYear = (d = new Date()) => d.getUTCFullYear() + (d.getUTCMonth() >= 7 ? 1 : 0);
export function familyOf(slots) {
  const s = new Set(slots || []), out = [];
  if ([0, 1, 5].some((x) => s.has(x))) out.push("G");
  if ([2, 3, 6].some((x) => s.has(x))) out.push("F");
  if (s.has(4)) out.push("C");
  return out.join(", ");
}
/* Fantasy player list -> { <espnId>: "G, F" }. The ids are ESPN's athlete ids,
   the same ones the team rosters carry. */
export function eligFrom(list) {
  const out = {};
  for (const p of Array.isArray(list) ? list : []) {
    const f = p && familyOf(p.eligibleSlots);
    if (f && p.id != null) out[String(p.id)] = f;
  }
  return out;
}

const HEAD = { "user-agent": "Mozilla/5.0 (compatible; LeagueLedger/1.0)", accept: "application/json" };
async function getJSON(url, ms = 8000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { headers: HEAD, signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status} from ${url.split("?")[0]}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}

/* Every club's roster, fetched together. All 30 or nothing: a refresh that lost
   a club would quietly drop its players back to the stale table. */
export async function fetchPlayers() {
  const teams = teamsFrom(await getJSON(TEAMS));
  if (teams.length < 30) throw new Error(`ESPN listed ${teams.length} clubs, expected 30`);
  const rosters = await Promise.all(teams.map(async (t) =>
    rosterFrom(await getJSON(`${TEAMS}/${t.id}/roster`), t.code)));
  const players = Object.assign({}, ...rosters);
  /* Positions are a bonus: a fantasy API failure keeps the clubs and leaves
     `el` off, and freshPlayers() keeps the last good positions. */
  let elig = null, own = {};
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(FANTASY(fantasyYear()), { signal: ctl.signal,
        headers: { ...HEAD, "x-fantasy-filter": JSON.stringify({ players: { limit: 5000 } }) } });
      if (r.ok) { const list = await r.json(); elig = eligFrom(list); own = ownFrom(list); }
    } finally { clearTimeout(timer); }
  } catch { elig = null; }
  /* % rostered across ESPN leagues (lib/trend.mjs). If the list above does not
     carry it, ESPN's player-info view does. A bonus either way. */
  if (Object.keys(own).length < 50) {
    try {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
      try {
        const r = await fetch(FANTASY(fantasyYear()).replace("players_wl", "kona_player_info"), { signal: ctl.signal,
          headers: { ...HEAD, "x-fantasy-filter": JSON.stringify({ players: { limit: 1500,
            sortPercOwned: { sortPriority: 1, sortAsc: false } } }) } });
        if (r.ok) own = ownFrom(await r.json());
      } finally { clearTimeout(timer); }
    } catch { own = {}; }
  }
  for (const [id, o] of Object.entries(own)) { if (players[id]) players[id].own = o; }
  if (elig && Object.keys(elig).length > 200) {
    for (const [id, p] of Object.entries(players)) { if (elig[id]) p.el = elig[id]; }
  } else {
    elig = null;
  }
  /* The injury report proper: what, expected return, the news line. It wins
     over the roster's bare status for anyone it lists. A failure keeps the
     roster's status — the chip still shows, just without the detail. */
  let report = 0;
  try {
    const rep = injuriesFrom(await getJSON(INJURIES));
    for (const [id, inj] of Object.entries(rep)) {
      if (players[id]) { players[id].inj = inj; report++; }
    }
  } catch { report = 0; }
  /* Each club's remaining games (leftFrom). A failure keeps the last copy
     (freshPlayers carries it over), like the positions. */
  let left = null;
  try {
    const tz = (typeof process !== "undefined" && process.env && process.env.LEAGUE_TZ) || "America/New_York";
    const got = await Promise.all(teams.map(async (t) => [t.code, leftFrom(await getJSON(`${TEAMS}/${t.id}/schedule`), tz)]));
    if (got.filter(([, d]) => d.length).length >= 25) left = Object.fromEntries(got);
  } catch { left = null; }
  /* `injv` marks a copy fetched since injuries were read (2: since the report
     with return dates was read), so an older cached copy is refreshed straight
     away rather than waiting out its six hours. */
  const injuries = Object.values(players).filter((p) => p.inj).length;
  const owned = Object.values(players).filter((p) => p.own).length;
  const out = { at: Date.now(), teams: teams.length, players, positions: !!elig, injv: 2, injuries, report, ownv: 1, owned };
  if (left) { out.left = left; out.leftv = 1; out.leftAt = Date.now(); }
  return out;
}

/* Refresh `nbaplayers` if it is older than `maxAge`, else return what is stored. */
export async function freshPlayers(s, maxAge) {
  let have = null;
  try { const raw = await s.get("nbaplayers"); have = raw ? JSON.parse(raw) : null; } catch { have = null; }
  if (have && have.injv >= 2 && have.leftv && have.ownv && Date.now() - (have.at || 0) < maxAge) return { ...have, cached: true };
  try {
    const slP = fetchSleeper(s).catch(() => null);   // in parallel with the rosters
    const got = await fetchPlayers();
    if (!got.left && have && have.left) { got.left = have.left; got.leftv = have.leftv; got.leftAt = have.leftAt; }
    /* ESPN's fantasy list failed this time: carry the last positions over. */
    if (!got.positions && have && have.players) {
      for (const [id, p] of Object.entries(got.players)) {
        const old = have.players[id];
        if (old && old.el) p.el = old.el;
      }
    }
    /* Pickup trends (lib/trend.mjs): ESPN's % rostered, one snapshot a night,
       our own 1- and 7-night change from those; and Sleeper's adds and drops
       over 24 hours. Both are bonuses and never fail the refresh. */
    try {
      const night = injNight(process.env.LEAGUE_TZ || "America/New_York");
      const cur = {};
      for (const [id, p] of Object.entries(got.players)) if (p.own) cur[id] = p.own;
      const raw = await s.get("ownlog");
      const log = noteOwn(raw ? JSON.parse(raw) : null, night, cur);
      if (Object.keys(cur).length) await s.set("ownlog", JSON.stringify(log));
      const tr = ownTrend(log, night);
      for (const [id, t] of Object.entries(tr)) if (got.players[id] && got.players[id].own) Object.assign(got.players[id].own, t);
    } catch { /* trends are a bonus */ }
    const sl = await slP;
    if (sl) got.sl = sl; else if (have && have.sl) got.sl = have.sl;
    await s.set("nbaplayers", JSON.stringify(got));
    /* The injury log (lib/injlog.mjs): never lets a failure reach the caller. */
    try {
      const raw = await s.get("injlog");
      const night = injNight(process.env.LEAGUE_TZ || "America/New_York");
      await s.set("injlog", JSON.stringify(noteInjuries(raw ? JSON.parse(raw) : null, got.players, night, nameKey)));
    } catch { /* the log is a bonus */ }
    return { ...got, cached: false };
  } catch (e) {
    if (have) return { ...have, cached: true, stale: true, error: String((e && e.message) || e) };
    throw e;
  }
}

/* Sleeper's public API (no key): adds and drops in the last 24 hours. Names
   come from its player dump, which Sleeper asks to be fetched at most daily, so
   it is cached in the `sleepernames` blob. Null on any failure. */
const SLEEPER = "https://api.sleeper.app/v1/players/nba";
export async function fetchSleeper(s) {
  let names = null;
  try { const raw = await s.get("sleepernames"); const j = raw ? JSON.parse(raw) : null;
    if (j && Date.now() - (j.at || 0) < 864e5) names = j.n; } catch { names = null; }
  if (!names) {
    const dump = await getJSON(SLEEPER, 10000);
    names = {};
    for (const [id, p] of Object.entries(dump || {})) {
      if (p && (p.active === false || (p.status && /inactive/i.test(p.status)))) continue;
      const n = sleeperName(p); if (n) names[id] = n;
    }
    if (Object.keys(names).length < 100) return null;
    try { await s.set("sleepernames", JSON.stringify({ at: Date.now(), n: names })); } catch { /* cache only */ }
  }
  const [add, drop] = await Promise.all(["add", "drop"].map((k) =>
    getJSON(`${SLEEPER}/trending/${k}?lookback_hours=24&limit=200`, 6000)));
  const by = sleeperFrom(add, drop, names, nameKey);
  return Object.keys(by).length ? { at: Date.now(), hours: 24, by } : null;
}
