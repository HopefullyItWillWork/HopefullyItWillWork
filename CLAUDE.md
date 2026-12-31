# League Ledger

A contract, cap and auction manager for a nine-team NBA fantasy dynasty league.
Live at hopefullyitwill.work, hosted on Netlify.

The whole app is one file: `deploy/index.html`. All data, styles and logic are
inlined. There is no build step and no framework. Keep it that way unless there
is a strong reason not to — a single file is why a non-developer can deploy this
by dragging a folder.

---

## Layout

```
deploy/
  index.html                    the entire app
  netlify.toml                  drag-and-drop config
  package.json                  installs @netlify/blobs for the functions
  netlify/functions/
    state.mjs                   shared storage API
    notify.mjs                  POST /api/notify — outgoing mail
    daily.mjs                   scheduled — the daily digest
    lib/league.mjs              blobs + Resend + the send ceiling
    lib/format.mjs              pure formatting and date logic (no imports)
    schedule.mjs                GET /api/schedule — NBA tip-off times, cached daily
netlify.toml                    git-build config: base = "deploy"
tests/                          the DOM stub and the assertions
```

`lib/` is a subdirectory on purpose: Netlify makes every top-level file in the
functions directory its own function, and a subdirectory only becomes one if it
holds a file named after it. Nothing under `lib/` gets an endpoint.

Netlify's base and publish directories both point at `deploy`, functions at
`deploy/netlify/functions`.

---

## Where everything lives (the layout, rebuilt 2026-10-14)

The app was reorganised around what a GM opens it to do. **Read this first if
you are adding or moving a screen.** The mockup it was built from:
claude.ai/artifact/4pR3ZBQhJScTeeS2waBeFL (Andrew's; ask him for access).

### The tabs

| Tab | Section id | What is on it |
|---|---|---|
| **Home** | `v-home` | the landing page: tonight so far (`#homeTonight`, live only), your snapshot (`#homeSnap`), the chat card (`#homeChat`), offseason auction/draft status (`#homeOff`), the preseason card (`#preBox2`), standings (`#realStand`), the 15-day chart (`#chartWrap`), last night's best (`#homeBest`), recent moves (`#homeFeed`) — `drawHome()` |
| **My Team** | `v-me` | two sub-views: **Team** `me-team` (the stats-period bar, one table that is the lineup and the roster in season — see 2026-11-13 — with its date bar) and **Standings** `me-stand`; the what-if lab (`#labWrap`, all year since 2026-10-25) and, offseason only, the auction impact card (`#bidWrap`) — `drawMeExtras()` |
| **League** | `v-league` (group) | sub-views **Standings** `lg-stand` (the default, first), **Clubs** `v-contracts`, **Transactions** `v-log`, **Waivers** `lg-waivers`, **Chat** `v-chat` (its own tab until 2026-11-16; the log scrolls in a 62vh box, unread badge on the League tab and the pill), then pushed right by `.subgap`: **Historical Data** `v-history`, **Cap rules** `v-rules` (also a top tab until 2026-11-16) |
| **Players** | `v-players` | **one list, no sub-tabs** (2026-11-16): the rater table under a **Ratings / Stats / Last night** switch (`PVIEW`, `ll_pview`, `setPView()`); "Which players" (`#rTeam`) adds Free agents, My team, My watch list, My projections (edited) and each club; every free agent carries the watch star and **Sign**, or **Claim** on waivers (`signCell()`, delegated, also on the player card). Free agents, My projections and Quick sign are retired: their ids route here through `PVALIAS` in `goTab()`; `v-proj`/`v-draft` stay in the DOM, hidden, because boot binds their controls. The dynamic rater's controls are gone (the engine is untouched). Offseason: the free agent classes (`#v-fa`) show under the list |
| **Trades** | `v-trade` | unchanged |
| **Auction** | `v-auction` | offseason only (`OFFSEASON_TABS`), and only while it runs — `auctionRunning()` |
| **Rookie draft** | `v-rookie` | offseason only, and only while `S.cfg.draft.open` |
| **Settings**, **Commissioner** | `v-settings`, `v-admin` | Settings has no tab in the bar since 2026-11-16 (`#setTab` stays, hidden, so `goTab()` finds it): the header's Settings button, or the club name on a phone, opens it. |
| **NBA Scores** | `v-scores` | the last tab, after Commissioner, for everyone (2026-11-20): every game of a night and its box score, like ESPN's games page — `scoresOpen()`, `drawScores()` (see below) |

Retired: the old Contracts, Player rater, Free agent classes, Quick sign, My
projections, Team trends, League history and Transactions tabs — every one of
them still exists as a sub-view or moved block **with the same element ids**, so
their draw functions were not touched. `v-lab` (the hidden Builder stub) and
`v-trends` are gone; their contents moved (see the table).

### Groups and sub-views

A group is one `<section class="view">` holding several `<div data-subview>`,
with a pill bar `<nav class="subnav">` whose buttons carry `data-sub="<id>"`.
`showSub(id)` shows one sub-view and presses its pill; `goTab(id)` accepts a
sub-view id and opens its group first, so `goTab('v-rater')` still works. Any
button with `data-go="<id>"` navigates (Home's shortcuts use it).

**To add a page:** a new top tab is a `<section class="view">` plus a
`<button role="tab" data-v>` in `#tabs`; a page inside League or Players is a
`<div class="subview" id data-subview hidden>` plus a pill. Phase-only pages go
in `OFFSEASON_TABS` / `SEASON_TABS` — `markPhaseTabs()` hides tabs AND pills.

Players › Free agents shows `#pfaSeason` (the signable list that used to be on
My Team) in season and `#v-fa` (the free agent classes) in the offseason —
`drawPlayersFA()`. League › Clubs: the payroll ledger is the club picker; the
picked club (`activeTeam`) gets `drawClubLive()` — its lineup tonight with each
man's numbers for the chosen period, its bench, its standing and strongest and
weakest categories, and a Propose a trade button — above `drawDetail()`.

**Home is two columns** (`.hometop`): the snapshot, the tape, standings and the
15-day chart on the left; League chat, Last night's best and Around the league
down the right from the top (stacking underneath on a phone).

**Home never suggests lineup moves** (league decision): it states facts —
how many of your starters play tonight, first tip — and the GM decides.

### The stats period

The header's "Stats shown" strip is gone (`#projBar` stays hidden). The same
choice is now a bar drawn into every `[data-perbar]` placeholder (My Team, a
club on League, the rater) by `drawPerBars()`; clicks go through `data-pm` to
`setProjMode()`. Periods: **7 days, 15 days, 30 days, Season** (this season's
box scores — `PROJSRC` `d7` `d15` `d30` `szn`), **2025–26** (`act`),
**Projection** (`agg`) and **Mine** (`mine`).

The live periods come from `LIVE[w]`, fetched once a day from
`GET /api/score?stats=<w>` (`loadLive()`), looked up by `liveLine()` through the
same name route as `espnTeamOf()`. `projFor()`/`pstat()` are still the one
place a stat line is chosen, so every table follows the period. Two rules for a
live period, both in `pstat()`: a player with no line in the window has played
**no games** in it (not last season's line), and a player with no `RATER` row
(this year's rookies) still gets his live line. The rater's games floor scales
with the window (`ratedFloor()`: 30% of the most games anyone has in it; 15 on a
full season).

Server side: `lib/pstats.mjs` (pure, `tests/pstats.test.js`) and `runPstats()` in
`lib/scorerun.mjs`, run by `score-nightly` after scoring. `plog-<season>` keeps
every night's lines; `pstats-<season>` holds the four windows, per game, keyed by
`nameKey()`. Windows are calendar days back from the latest night. Until the
regular season has a night they are built from preseason nights and say so.

### The Jam theme and the tale of the tape (2026-10-14)

**A third theme**, NBA Jam's arcade cabinet with a 90s warm-up-jacket palette.
The theme button cycles `dark -> light -> jam` (`THEMES`, `nextTheme()`); an
unknown stored value reads as dark. Jam is a dark theme, so every
`=== 'light'` check in the app is already right for it. It is a token set plus
decorative rules, all scoped to `[data-theme="jam"]` at the end of the
stylesheet: striped and hardwood bands on the masthead, bevelled arcade tabs
and buttons, hard black shadows on cards. Mockup:
claude.ai/artifact/6tT3QbD4Sd6XrNLMMEDir1.

**Arcade headshots** (2026-11-18): under Jam, every `.hs` gets `filter:url(#jamhs)`,
an SVG filter defined once at the top of `<body>`: saturation 1.6, then each channel
cut to four flat bands. Jam's 2px black ring is the outline (an outline filter only
traced the circle, since the headshot sits on a solid background). A browser filter
on the same ESPN image; nothing stored. Measured over the 647-row Players list: no
difference in frame time. Mockups (A arcade, B sprite, C comic) were in the
2026-11-18 session; A was chosen.

**The arcade fonts stay off the tables.** Bungee (`--arcade`) is on headings
and the brand, Press Start 2P (`--pixel`) on tabs and the small labels, VT323
(`--led`) on scoreboard figures (Home's cards, the tape). Body text is Chakra
Petch (`--body`), squared-off like the cabinet lettering but readable small. Table numbers keep
the ledger's mono: a pixel font at table size is unreadable on a phone. Last
night's best line wears a "He's on fire!" call — it is the best line of the
night and nothing more is claimed for it.

**The tale of the tape** (`#homeTape`, `drawTape()`) is on Home in every
theme: the GM's club against **any club he picks**, its league rank in all
nine categories side by side, and who leads each. A signed-in GM always opens on the club directly above
him (below for the leader), following the standings; picking another lasts this
visit only (`TAPEPEEK`, 2026-11-16). Signed out or as the commissioner the picks
are remembered (`ll_tape`). Signed out or as the commissioner, both sides are pickable.
Season results once a night is scored (`SCORE.standings`, the same roto points
the Standings table shows); before that, `standings()`'s projection under the
stats period in front of the GM, and the header says which. `tapeRanks()`,
`tapeDefault()` and `tapeData()` are pure. The panel is rewritten only when its
HTML changed, so the poll does not snap shut a select the GM has open.

### Making it read like a website, not a manual (2026-10-14)

**Explanations sit behind a small "i".** A paragraph that explains how
something works is `p.note.explain`: hidden until its button is pressed.
`infoNotes()` wires them — the button goes in the heading right above (or in a
`.tapehd`/`.dhead` header row above), else just before the note. It is
idempotent and re-run by `render()` and a `MutationObserver`, because a heading
rewritten with `textContent` (the rater's) loses its button. A note the GM
opened stays open across a redraw (`INFOOPEN`). **Status lines stay visible** —
anything that says what is true right now (waiting on a club, a save result, a
warning) is a plain `p.note`. New explanatory copy should be `explain`.

**Club colours.** `S.teams[t].brand = {c:'#RRGGBB', ab:'OS'}`, set by the GM on
Settings › Team colours. It rides rosters, so it merges per club and a rename
carries it. `clubBrand()` gives a stable colour from the name and the initials
when nothing is set; `clubBadge(t)` is the badge every screen uses (standings,
the tape, the club page, Home's feed and presence). `inkOn()` picks black or
white text for the colour.

**Headshots** are ESPN's (`a.espncdn.com/combiner/...headshots/nba/players/full/<id>.png`),
by the ESPN id `/api/players` already carries (`NBAP.ids`, resolved through the
same name route as `espnTeamOf()` — `espnIdOf()`). No id, no picture, and a
picture that fails to load removes itself. On the lineup rows, last night's
best and the player card.

**Presence.** The once-a-minute `&chat=…&me=<club>` poll now also stamps that
club in the `seen` blob and returns everyone's stamp (`state.mjs`, capped at 40
names). Home's "Around the league" shows who was seen in the last five minutes
(`drawHomeLive()`) above the roster moves list. It used to repeat the latest
three moves as well, which said everything twice; it was dropped 2026-11-16.

**Empty states** say what is coming rather than what is missing. With
`S.cfg.opener` set (Commissioner › League settings › Opening night) the
standings show a countdown (`daysToOpener()`). The old "What the nightly job
needs to write" developer box on Home is gone — the feed is built.

**Sharing.** `og:` and `twitter:` tags point at `deploy/og.png` (1200×630) and
`deploy/icon-180.png` is the home-screen icon; both are drawn in the Jam look.
`og:image` is an absolute URL on hopefullyitwill.work, so a preview deploy's
link still shows the live image.

### Standings, the lineup's date bar, roster stats (2026-10-14)

**Standings are drawn three times** — League Home, My Team › Standings and League › Standings — by one
function, `drawStandBox()`, keyed by `STANDBOX`. Three views (`STANDMODE`,
remembered in `ll_standmode`): **Totals**, **Last night** (the latest scored
night alone, through `standingsFor()`) and **Roto points** (each category's
points instead of its total). The period select is **Season to date / Last 7 / 15 / 30
days** (`STANDPER`, `ll_standper`, shared by all three tables; it replaced
"Week of" on 2026-11-16): calendar days back from the latest scored night. Two more views (2026-12-07): **Per game**
(each counting total ÷ the club's games played) and **At 920** (that rate × the cap),
each cell with its place in the category under it (`small.crk`), roto ranked on the
rate (`standingsFor(days, true)`, the race chart's "Per game played" rule). The roto total is `td.rotot`, sticky to the
right edge like an action column.

**Lineup and results are one box.** A date bar (`drawLuNav()`, `LUVIEW`) sits
over the lineup: tonight is the editable lineup; the arrows or the date picker
go back to any night (or week) and show what scored — the Results code
(`drawLastNight()`) draws it and hides its own controls (`#lnWrap.combined`).
With lineups closed (offseason) Results stands alone as before. **League › Clubs has the
same date bar** for whichever club is picked (`CLUBVIEW`, `clubGo()`), resetting to
tonight when the club changes. Both bars are `dateBar(box, view, go, dateId)` and
both draw a past night through `resultsInto(club, mode, day, headId, bodyId,
tblId)`, which is what `drawLastNight()` delegates to. Game times read
"CLE tips off at 7:30 PM ET" (`clock12()`); a starter with no game says so.
The lineup grid carries its own **Game** column (club, tip-off, Locked / Tips
off, No game) after the player, and a tenth stat column, **PR** (`rtg()`), so
`.lurow` is `44px minmax(300px,1fr) 118px repeat(10, …)` and the cap is
**1240px**, not 1040: the bench row's name, tag, Start select and IR button need
the 300px, and at 1040 they spilled into the game column.

**My Roster** shows PR and a per-game line from a toggle — **T7, T15, YTD**
(the rolling windows, `liveLine()`) or **2025–26** (`RATER`) — `ROSTAT`
(`ll_rostat`), `rosLine()`/`rosVal()`/`rosCells()`. The last option,
**Contract**, swaps the stat columns for salary by season (this one and the
three after), years left, option, rights and year acquired (`rosHeads()`).
**Auction and Rookie draft are tabs only while they run** (`markPhaseTabs()`):
the auction while `auctionRunning()` (room open, or a lot still being settled),
the draft while it is open. Both switches are on the Commissioner tab. It is independent of the
stats-period bar, which still drives PR.

**Headshots everywhere**: `addHeadshots()` runs after drawing (with
`infoNotes()`, from the `MutationObserver`) and puts a picture in every
`.pname[data-player]`, every `tr[data-player]`'s first cell and every
`[data-hs]` cell. A new table gets pictures by marking its name cell
`data-hs="<name>"`. ESPN's rosters now load at boot in every phase.

### Speed (2026-10-14)

**`render()` draws only what is on screen.** It used to redraw every page —
~0.8s per poll that changed anything, 45,000 DOM nodes — almost all of it into
hidden pages. The heavy draw functions (`drawRater`, `drawFA`, `drawFAList`,
`drawQuickPool`, `drawLogs`, `drawMe`, `drawAuction`, `drawStrategy`,
`drawProjTab`, `drawLabPool`, `drawDraft`, `drawTradeLists`) call
`offscreen(id)` first, after any side effect outside their own page (tab
badges, tab visibility), and skip a hidden page, setting `DRAWSKIPPED`.
`goTab()` and `showSub()` call `catchUp()`, which re-renders once when a page
comes into view. Measured: render 784ms → 8ms, 2,700 nodes. Only in a real
browser (`REALDOM`): the Node stub has no layout and its tests read pages
straight after `render()`. **A new heavy draw function should gate itself the
same way.** Boot fetches the three club boxes (projections, strategy, notes) in
parallel rather than one after another.

**`canon()` is memoised (2026-11-20).** A name RATER does not carry (rookies, call-ups,
every live-window man) used to rescan and re-strip all 586 RATER keys on each call, and
`signedClub()`/`heldBy()` call it for every roster entry on every Players row: ~75% of a
live-period render (~525ms here, seconds on a phone). The stripped index is built once and
answers are kept in `CANONMEMO`; `ALIAS` and `NAMEFIX` are still read first, so a
commissioner alias applies at once. Do not put a per-call scan of `RATER`/`RIDX` back.

### My Team is one table; PR on Averages or Totals (2026-11-13)

- **Lineup and roster are one table** in season. `drawLineup()`'s rows carry
  GP, the nine categories and PR for the stats period, then the roster actions
  (Edit for the commissioner, Length, Block/Unlist, Cut) in `.luacts`, whose
  width is set per viewer in `--luacts` (every row is its own grid, so a
  content-sized track lined up nothing). A **Stats / Contract** toggle
  (`LUMODE`, `ll_lumode`) swaps the categories for salary by season, years,
  option, rights and year acquired. `#rosWrap` (the old My roster table) is
  hidden while the lineup shows and still drawn, because Export CSV reads it;
  in the offseason it is the roster as before. The lineup grid is now
  `44px minmax(300px,1fr) 118px 34px repeat(10,…) var(--luacts)`, capped at
  1440px, scrolling below 1240px; the actions pin right only above 640px.
- **PR basis, `PRBASIS`** (`ll_prbasis`, per browser): the Stats bar's
  **PR on: Per game / Totals** (called Averages / Totals until 2026-11-16, which
  GMs found unclear) is the one switch (`setPrBasis()`; `raterBasis()` reads it);
  `prHint()` writes the sentence under the bar saying what the current choice
  measures. The rater's old `#rBasis` select is hidden, kept only in sync. Averages is the old per-game rating
  with the period's games floor. Totals rates per game × games, so missed games
  count against a player, and passes `raterScore(…,{all:true})`: everyone with a
  game is scored against the field the floor defines (`R.also`, no rank) instead
  of dropping out. The rater tab never passes `all`. On Totals the table's
  numbers are the period's totals too (`luTotals()`).
- **`ratingPool()`** adds, in a live window, everyone in the window with no
  `RATER` row (this year's rookies), keyed by the feed's spelling; `rtg()`
  falls back to it through `liveLine()`. Before this, a rookie had no PR.
- A player with **no games in a live period** shows dashes, not zeroes.
- **Five views on the table** (`LUMODE`): **Stats**; **Trending** — PR7, PR15,
  PR30, Season and season rank side by side, like ESPN (`trendRatings(w)`
  rates each window by switching `useProj`/`PROJSRC` for the computation and
  putting them back, cached in `TRENDCACHE` per window, basis and feed day);
  **Ratings** — each category's z-score, summing to PR, ESPN's rater breakdown
  (`rtgZ()`, from the same pass as `ratings()`, in `RTGZ`); **News** — the injury
  report per player; **Contract**.

### Usability pass (2026-11-13)

A walk-through as a GM on a phone found the daily path buried. What changed:

- **My Team in season leads with the lineup.** The cap grid is one line,
  `meStrip()` (`.mefacts`): place, games played and the pace (`gamesPace()`,
  pure, the digest's rule), the IR, payroll, cap space, room to the hard cap.
  The old "Projected games, full season" summed games in the stats period — 86
  of 920 on 15 days with 145 played — and is gone in season (the offseason grid
  keeps "Projected games"). He's on fire (`#meFire`) moved below the table. The
  night is the heading (`h2.luh` holds `#luNav`, Export and the "i"); the view
  toggle, a one-line status (`.lustat`) and Best/Start/Bench share one row
  (`.lutools`). View descriptions are button tooltips. First lineup row on a
  phone: 1,536px down before, ~550px after.
- **Phone, 2026-11-27**: League › Clubs picks the club from a select (the chips
  took a screen); the standings never clip a manager's short name; League's pills
  wrap with no spacer; saved to the home screen the page is `viewport-fit=cover`
  and `.mast` pads by `env(safe-area-inset-top)`.
- **Phone header** (≤640px): not sticky (the tabs are fixed to the bottom), and a
  signed-in GM sees the brand and one button with his club name, which opens
  Settings (`.mast.gmin`, `.whoclub`). **Theme and Sign out are on Settings**
  (`#setDevice`, `data-settheme`, `data-signout`). 146px → 59px.
- **The stats-period bar is a select on a phone** (`.persel`, `data-pmsel`); the
  seven buttons wrapped onto two lines. Players › Free agents has the bar too.
- **Home redraws when the scores land** (`loadDaily()` calls `drawHome()`): the
  place card and the tape showed the boot-time projection ("8th, Projected")
  beside a standings table showing the season.
- Free agents drops **Max bid** in season; rating columns are headed **PR**
  everywhere; Home's first tip is `clock12()` (Pacific, 12-hour).
- **Standings on a phone**: club names ellipsised on one line, games as "159"
  (`.gpcap` hidden), the GM's name line hidden.

### Type and shape (2026-11-16)

Mockup: claude.ai/artifact/KiW7s36rLwrjYLbUvkbvrs (shape option B chosen).

- **Six sizes.** Every `font-size` is a token: `--t1` 11, `--t2` 13, `--t3` 15,
  `--t4` 19, `--t5` 26, plus 32px figures on fact cards. There were ~25 sizes in
  half-pixel steps; do not add new px sizes. Jam's display faces (`--pixel`,
  `--led`, `--arcade`) keep their own sizes.
- **Monospace is for numbers.** Names, labels, chips, buttons and status lines are
  `--body`; stat cells, money and figures stay `--mono`. `--disp` (Barlow) is the
  brand only.
- **Small caps only on table heads and card labels.** Toggles, chips, pills and
  row actions are sentence case. The toggles are segmented (`--segon` marks the
  selected one); the accent is for your own club, the subnav's pressed pill and
  the primary button. The tape's rival-side leads are plain, yours are the accent.
- **Nested corners:** cards `--r-l` 12, controls `--r` 8, chips `--r-s` 5. Jam
  sets all three to 0.
- **My Team's facts are cards** (`.mefact`, `meStrip()`): Place, Games, Payroll,
  To the hard cap, Injured reserve (and Released salary when there is any).
- **`.scroller` tables sit on `--panel`**, pinned column included; the pinned cell
  used to paint the page colour and read as an inverted block in light.

### The lineup's night, and nights set ahead (2026-11-16)

- **The night rolls at 4 AM Eastern, not midnight** (`LUROLL`, `luNight()`). At
  midnight Eastern the West Coast games were still on, and the lineup jumped to
  tomorrow under a Pacific GM at 9 PM. `luNight()` is what the lineup, the lock,
  the schedule fetch, Home's Tonight card and both date bars read; `dayKey()` is
  still the date everything else is stamped with. Past midnight, last night's
  clock reads 24:xx (`nightMinutes()`), so all of its games stay locked. 4 AM is
  after the last game and before the morning carry (09:15 UTC).
- **A lineup can be set up to 14 nights ahead** (`LUAHEAD`): the date bar's ▶ and
  date picker go forward, and that night is edited exactly like tonight (its own
  schedule, `SCHEDS[day]`, fetched on open; nothing locks). It is stored as a plan,
  `S.teams[t].luf = {day: {s, at}}`, beside `lu = {d, s}`. **The lineup for a night
  is the newest plan on or before it, unless `lu` was set on or after that plan's
  night** — `lineupOf(t, day)` in the page, `lineupFor(team, day)` in
  `lib/lineups.mjs`, the same rule. So a plan persists until changed, and editing
  tonight does not overwrite a night already planned. `putLineup(t, day, s)` is the
  one writer; plans for nights reached are dropped as it writes.
- Server: `POST /api/lineups` takes `day` (yesterday to 30 days ahead) and files
  the save under it (`src:"plan"` for a night ahead); the time is still the
  server's. The morning carry copies `lineupFor()`, not `lu`. **The carry now files a club
  whenever its lineup for the day differs from the last entry filed for it** (not
  only when nothing is filed): a plan filed days ago and since changed or cleared
  would otherwise stand. Overrides are never carried over. The daily email's
  "tonight" and the scoring diagnostics read `lineupFor()` too. Tonight's view
  lists nights set ahead, with **Clear them** (`clearPlans()`, re-files those nights). Pruning (a release,
  the IR, waivers) clears a man from every plan too and re-files them.
- The **OUT/DTD chip opens the player card** (`data-player`), which leads with the
  report and the news. A no-game row dims its numbers to .7 and nothing else.

### Live stats during games (2026-11-16)

- `live-stats.mjs`, scheduled every 5 minutes UTC 16:00–08:59, runs `runLive()`
  (`lib/live.mjs`). `gate()` stops it without asking ESPN before the night's first
  tip (from the cached `sched-<night>`), on a night with no games, and once every
  game is final; the night rolls at 4 AM league time, like the page. Otherwise one
  scoreboard, and a box score only for a game in progress or newly final (a game
  captured final is kept). `scoreLive()` (`lib/scorerun.mjs`) scores the night with
  the same rule and inputs as `runScore()` and **writes nothing**: the result is the
  one `live` blob. The morning feed and scoring are untouched and stay the record.
- `GET /api/score?live=1` serves it with club names; `POST ?live=1[&force=1]` runs it
  now (once a minute).
- Page: `LIVENOW`, fetched every 2.5 minutes only while `liveWanted()`. My Team gets
  a **Tonight** view (first in the toggle when there is live data: tonight's box
  score per player, MIN in the GP column), the Game column shows the clock ("Q3
  4:12", "Final"), and a "live · Tonight so far" line with the club's totals.
  Under the starters, a **Tonight so far** total row (`totalRow` in `drawLineup()`:
  starters only, summed from the same lines, before the game cap).
  Standings: Season to date adds tonight (`liveTotals()`), and Last night becomes
  **Tonight (live)**; the note says live and when. Everything live is labelled so.

- **Tonight's race** (`liveRace()`): the season table without and with tonight so
  far, by club. Standings put ▲/▼ on a place that moved and ±roto beside the total;
  the lineup's live line says "roto +2, 3rd → 2nd" and arrows the categories that moved.
- **Your players, every minute** (`fastTick()`, `FAST`): with the Tonight view open
  the page asks ESPN itself (CORS allows it, ~45KB a game compressed) for the games
  your starters are in. Only per-player lines come from it — `nowLine()`/`nowGame()`
  prefer it — club totals and standings stay the server's; the line says both times.
- **When it falls behind**: `liveStale()` (no fresh copy for 15 minutes during
  games) shows a warning on the lineup and the standings. `live-run` is the last run
  (skips written only when the reason changes), and the morning's `score-nightly`
  writes `live-drift` (`driftOf()`: official minus live, per club). Commissioner ›
  Stats and scoring shows both in a **Live stats** cell, with **Live update now**.

### Team name and manager, kept apart (2026-11-16)

The team name is the club's key (`S.teams` key, renameable); the manager is
`S.teams[t].gm` (the person, kept through renames). Four clubs still carried their
manager's surname as the team name (Coulter, D. Fink, N. Fink, Osborn) with no
manager on file, one had none, and one manager record held the team name.
**Commissioner › Clubs and managers** (`drawClubsManagers()`, `saveClubManager()`)
edits both in one row: a rename through `renameClub()` and the manager set or
corrected, in one confirm and one write. `knownManagers()` reads HIST (newest
season first) for the manager list and last season's team name; `managerNamed()`
spots a club named after its manager; `gmLooksWrong()` a manager record that is
the team name. A warning above the table counts all three.

**A signed-in GM follows his club through a rename** (`renamedTo()`, `followMe()`,
called where a gone club used to sign him out): his own work is stored and
encrypted under the club's name, so a commissioner rename made it look lost. This
browser's copies move (`moveClubLocals()`, now including the watch list) and are
re-seeded under the new name. A removed club still signs him out.

**Games played counts tonight live** (`gamesTonight()`): starters who have appeared
in a box score tonight (up to the cap) are added to My Team's and Home's Games
cards and to the pace, and starters in a game under way who have not yet appeared
are shown as "locked in". Drops away once the morning's scoring has the night.

### Easter eggs and banners (2026-11-16)

- **Big-head mode**: the Konami code (↑↑↓↓←→←→ B A; on a phone the same swipes
  then two taps) toggles `body.bighead` and flashes BOOMSHAKALAKA. Not saved.
- **Heating up / on fire**: `noteHeat()` keeps each live player's points and threes
  per update; `heatOf()` over the last eight minutes: 7+ points or 2 threes is
  heating up, 12+ or 3 is on fire. A flame by the name in the lineup (`heatTag()`,
  flames only below 1240px). Approximate: there is no play-by-play.
- **Minutes everywhere live** (2026-12-13): Court Mode's player tiles ("22 pts · 31 min"),
  Home's Last night's best, /heatcheck and the Kobe watch bar carry minutes played
  (`minTxt()`); the Tonight view and Court Mode's scoreboard already had MIN.
- **Championship banners**: titles belong to the manager (`managerOf()`: the manager
  on file, else the one a manager-named club names), read from HIST rk 1
  (`titlesOf()`). Pennants beside the club name on My Team and the club page
  (`bannersHtml()`). No trophies in Standings (2026-11-16): nobody is reminded of
  what they have not won. `titleTag()` is unused.
- **The origin story**: five clicks on the logo opens a card (`openOrigin()`): the
  signed-in manager's seasons and every champion.
- **Auction night**: the club that wins a lot gets FROM DOWNTOWN! (IS IT THE SHOES?!
  past $30) on its own screen, once per award per browser (`auctionCall()`,
  `ll_auccall`; the first look at an already-closed lot is only noted). `showBoom()`
  is the shared call-out.
- **Rivalry**: the Tale of the Tape's footer adds the managers' all-time record
  against each other from HIST (`rivalry()`).
- **Maxed out**: a Games card at exactly the cap turns gold.
- **At the buzzer**: a game seen in its last minute (4th or OT, clock ≤ 1:00, or
  "End of") on one update and final on the next; a player in it who scored in
  between gets a quiet amber "at the buzzer" on his Game line (`HEAT.buzz`, fed by
  `noteHeat(players, games)`).
- **Ice cold no more**: the live line names a category the club ranks last in for
  the season and leads tonight.
- **/jam** in chat posts nothing and jams that screen.
- **Rule 0**: the Cap rules "i" three times quickly adds "Rule 0. Hopefully it'll
  work." to the top of the rules (the page gained an explain note for the "i").
- **Build tapper**: Settings shows the build (`#setBuild`); seven quick taps open
  "You're already a GM" with league trivia (`#devCard`).
- **Chat commands** (post nothing): `/jam`, `/shoes`, `/onfire` (your starters'
  flames for a minute, `FIREME`), `/heatcheck` (who is heating up league-wide,
  `openHeatCheck()`).
- **Stat feats** (`featsOf()`, over PTS/REB/AST/STL/BLK): trip-dub (three in double
  figures) is a quiet chip; **5×5** (all five at 5+), **quad-dub** (four in double
  figures) and **5×10** are gold chips, a bar at the top of every page for the
  night, and one arcade call per player per night per browser (`featCall()`,
  `ll_feat_<night>`).
- **Kobe watch**: anyone at 60+ in a game under way shares that bar (`drawKobe()`,
  from `render()`).
- **Day one**: picking 2016-10-25 on the lineup date bar says "Nothing here yet.
  Hopefully it'll work." and opens the origin card.
- **The trophy room**: the pennants are a button (`data-trophies`) that opens the
  rafters (`openTrophies()`): each title, its team name and roto total.
- **Findable, not obvious**: the logo's tooltip hints at the five clicks; the Konami
  code is printed, small and dim, at the very bottom of League › Cap rules, in every
  theme (`.konhint`): a reward for reading the rules to the end.
- Pennants are `.pennant`/`.pennants`: `.banner`/`.banners` are Historical Data's
  champion cards, and reusing the name broke them.

### NBA Scores tab (2026-11-20)

`v-scores`, button `#scoresTab` (last in `#tabs`, always shown). An ESPN-style games page
read **by the page itself** from ESPN (CORS allows it, like `fastTick()`): nothing on the
server. State is `SC` (`day`, `games`, `gid`, `box`).

- `scLoad()` fetches `ESPNSB?dates=` for `SC.day` (default `luNight()`; the date bar's
  arrows, picker and Tonight button call `scGo()`); a card per game with records, score
  and tip time / live clock / Final.
- **Header (2026-12-31)**: the arrows name the day they go to ("‹ Tue, Dec 29"), the day
  shown sits between them (Tonight / Last night / Tomorrow under it), "Back to tonight"
  appears only on another day. On desktop (over 820px) `#scStrip` shows every game in one
  wrapping bar, **All games** first, and stays up over an open box score; on a phone
  `#scBack` ("← All games") sits above the box score instead. `scPick(id)` opens a game
  (`''` for all); `SC.busy` holds the day being fetched and a late answer is dropped.
- Click a card: `scBox()` fetches `ESPNSUM?event=` and `drawScoreBox()` draws both teams'
  lines (MIN PTS REB AST STL BLK TO FG 3PT FT +/-, team totals, DNPs with the reason).
  Columns are found by key name, never position. "All games" (the strip, or the phone's button) goes back.
- A player's name is `td.pn[data-player]`, so the shared player card opens; a man with no
  `RATER` row gets its "no stats on file" card.
- It is **not** drawn by `render()`: `goTab('v-scores')` calls `scoresOpen()`, and a
  one-minute interval reloads while the tab is open and a game is live (or a box is open).
- Dates are ESPN's (Eastern); the tab is not part of `markPhaseTabs()`.

**The score tape** (2026-11-27, Nathan's idea): while any NBA game is under way, a
broadcast-style crawl runs along the bottom of every page (`#scoreTape`, class
`.stape` — `.tape` is the tale of the tape). `tickLoad()` reads `ESPNSB` for
`luNight()` from the page: once a minute while a game is live, every ten minutes
otherwise, never while hidden, real browser only. `drawTicker()`: live games first,
then finals, then games to come; an amber dot on a game with one of your starters;
a tap opens that game's box on NBA Scores; hover pauses; reduced motion makes it a
strip you swipe; × hides it for the night (`ll_tickoff`). On a phone it sits on the
tab bar (`--tabsH`, measured).

**Last night's best on Home** (`drawHomeBest()`): when the newest scored night is older
than last night (`scShift(luNight(),-1)`), it reads last night's finished games from ESPN
instead (`boxFrom()`), every NBA player, headed "· all NBA, not yet scored", with the NBA
club rather than a league club. Once scoring has last night it is the usual started-players
list again.

**The player card scrolls inside itself**: `#dlgPlayer` is `overflow:hidden`, `.dlg` is a
flex column capped at 88dvh and `#dlgPlayerBody` scrolls, so the X and Close stay put and the
last-five table is reachable. `.watchrow` keeps 150px clear on the right (the headshot and
the X sit there; Sign was underneath them). Phones keep the full-screen card.

### Home's charts: three tabs (2026-11-17)

Home's chart box has a tab row (`#chTabs`, `CHARTVIEW`, `ll_chart`): **Rolling 15
days** (the old chart, `drawTrend()`), **The race** (`drawRace()`, pure
`raceSeries(days)`: each club's roto points in the season-to-date standings after
every night, through `standingsFor()`, so its last night IS the Standings table)
and **Games pace** (`drawPace()`, pure `paceSeries(days, cap, end)`: games played
minus an even pace to the cap by the season's end, `S.cfg.seasonEnd` or Apr 12,
with a table of games, vs pace, on pace for and the date the club reaches the cap;
`gamesPace()`'s rule, so it agrees with the Games card). Your club is gold, the
club directly above you blue on the race; tapping a line, a name or a table row
picks a club out (`CHARTPICK`, this visit only). The drawing's width is the box's
own (`chW()`), so text renders at its real size; the old 880-wide chart scaled to
60% in Home's column. Facts only. Mockup: the "Season charts" page of
claude.ai/artifact/KiW7s36rLwrjYLbUvkbvrs.

**All three share one frame** (2026-11-17): `chFrame()` (grid, dates as "Oct 20"),
`chW()` sizing, `chLineStyle()` (you gold, a pick blue, the rest grey),
`chLabels()` (clubs ranked down the right with their value; turnovers rank fewest
first) and `chLegend()`. The rolling chart (`drawRoll()`) used to colour every
club, label dates 10-20, dip below zero and toggle clubs off from its legend.

**Scores in the Game column** (2026-11-17): both live feeds carry `hs`/`as`
(`liveGames()` in `lib/live.mjs`, and `fastTick()`); `gameScore(g, name)` turns
them to the player's side. Final: "W 111–102" over "Final · @TOR · NY"; under way,
the running score under the clock.

**My Team opens on Tonight once your first game is on** (2026-11-17): the first
lineup draw after one of the GM's own starters has tipped, with live numbers in,
switches `LUMODE` to `now` once per night per browser (`ll_luauto`); picking a view
by hand while live also sets it, so his choice stands for the night. Not for the
commissioner viewing a club.

**Place is live** (`placeNow()`): while tonight's games are on, My Team's and
Home's Place cards read the standings with tonight so far added (the live line's
and the Standings table's numbers), tagged live, with where the night started.

### The rater lists everyone, rookies included (2026-11-18)

The Players list was built from `RATER` (2025-26) alone, so this season's rookies and
call-ups were missing, even filtered to their own club. `drawRater()` now scores
`raterTablePool()` (`ratingPool()`, the same field PR uses everywhere, with a live
rookie under his roster spelling so the club filter finds him) and appends
`rosteredWithout(R)`: any rostered man with no line in the period, as an unrated
"no games on file" row. On Season, 61 players not in last season's table now show.

### The player card counts missed games (2026-11-18)

"Last 5 games" is his NBA club's last five games, not his: `lastGames()` in
`lib/pstats.mjs` (pure, `tests/pstats.test.js`) walks `plog` newest first and returns
`{day, t, dnp:true}` for a night his club played without him (a night counts as his
club's when anyone on it carries that club). His club is the one on his newest line,
else the `team` the page sends (`nbaTeamOf()`), so a man out all season still shows
his club's games. The card draws a DNP row of dashes.

### The player card's season chart (2026-12-14)

At the bottom of the player card (`data-gchart`, `gchartFill()`, `gchartHtml()`): a
stat picked from a select (`GCSTAT`, `ll_gchart`) as his **season average after
each game played** (`seasonAvgSeries()`, pure), each game's own number a faint dot.
FG% and FT% are cumulative makes over attempts, not an average of nights, and their axis stops at 100%. DNPs are
left out. Data is `GET /api/score?log=…&n=120` (`n` added, capped at 120; default
still 5), cached per player in `GLOG` like Last 5 games. A **5-game average** checkbox
(`GCTREND`, `ll_gtrend`) adds a dashed line of his average over his last five games
played (`r5` in `seasonAvgSeries()`; a rate is those games' makes over attempts),
and the caption gives where it stands against the season average. It replaced a
least-squares trendline the league found useless.

### Games missed and the injury log (2026-11-18)

- **Counted from the box scores**: `windowsFrom(plog, injlog)` in `lib/pstats.mjs`
  adds, per window, `teams` (nights each NBA club played; a night is a club's when
  anyone on it carries that club) and `miss[k] = {m, o}` (nights his club played
  without him, and how many of those ESPN's report listed him). His club is the one
  on his newest line, else the injury log's. `GET /api/score?stats=<w>` returns both
  (null until the first rebuild after this shipped).
- **The injury log** (`lib/injlog.mjs`, pure): every `nbaplayers` refresh folds the
  report into the `injlog` blob under the league night (4 AM roll), merging within
  a night. It started 2026-11-18, so earlier misses have no reason on file.
- Page: `missedOf(name, w)` (a man with no line this season is charged only if a
  current ESPN roster has him — `NBATM` is last season's), a **Missed** column on
  the Players list (the stats period, Season under 2025–26/Projection; sortable),
  **League › Standings › Games missed** (`drawMissed()`, `missedByClub()`: each
  club's roster today), the player card's "Games missed" line (`missLineHtml()`)
  and the DNP rows carry the report when the log has it (`lastGames(…, injlog)`).

### Games left replaces the date pace (2026-11-25)

- **Server**: `fetchPlayers()` also reads each NBA club's schedule feed
  (`teams/<id>/schedule`); `leftFrom()` (pure, `lib/nba.mjs`, `tests/nba.test.js`) keeps
  the regular-season games not yet completed as league-time dates (postponed left out).
  Carried on `nbaplayers` as `left: {code: [dates]}` (`leftv` 1; a copy without it is
  refreshed at once; a failed fetch keeps the last).
- **Page**: `gamesLeft(T, used)` — every active player's (contracted, off the IR) games
  still on his club's schedule (tonight counts until his game tips), against what is
  left under the cap: `{left, out, need, spare}`. `out` = games by players ESPN lists
  as out. My Team's and Home's Games cards read "227 / 920" and "Pace: 1,143"
  (played + left on the schedule; red under the cap), the working in the tooltip
  (2026-11-27: the three-number line read as a puzzle); the old date pace (`gamesPace()`) is only the fallback before the
  schedules load. Home's chart tab **Games left** (`drawPace()`) is a bar per club,
  played solid and left light, the cap marked, with a GP / Left / To 920 / Spare / Out
  table. `paceSeries()` stays (tests). The weekly email says the same (`gamesLeftFor()` in
  `lib/digest.mjs`, pure, `tests/mail.test.js`: games after the last scored night),
  falling back to the date pace only when `nbaplayers` has no `left`.

### Around the league: one line per move (2026-11-18)

Home's feed runs the moves through `feedMoves()` (pure): a "X released — $1.00 —
to sign Y" and Y's signing are one line ("Signed Y, $1.00 × 1 yr (Early Bird);
released X"), a bare release of the same man by the same club within ten minutes
of one of those is dropped (the sheet's two spellings of Poeltl logged him twice),
and the club is shown under its name today (`renamedTo()`). The log and the
Transactions page are unchanged.

### Weekly awards (2026-11-16)

Home, under the tape (`#homeAwards`, `drawAwards()`, pure `weeklyAwards(days,
night)`): last Monday–Sunday from `SCORE.days`. Won the week, then from a pool —
best night, biggest climber (season rank before and after the week), most games,
sharpshooter (3P), glass cleaner (REB), dimes (AST), lockdown (STL+BLK) — the
ones that spread across clubs first, up to five, repeats only to make four.
Facts only, never a suggestion.

### Five changes from the second mockup (2026-11-16)

Mockup: the "Six changes" page of claude.ai/artifact/KiW7s36rLwrjYLbUvkbvrs (3, rating colours, was not taken).

- **Game column**: a game to come is an amber time pill (`.lutime`, no "PT"; the full
  time is the tooltip), a started one is a padlock and "Locked" (`.lulock`), and a
  row whose man has no game is faded (`.lurow:has(.lugame.nog)`).
- **Row actions are a ⋯ menu** (`details.rmenu` > `.rmpop`): Move to injured reserve,
  Set contract length, Put on / Take off the trade block, Edit contract (commissioner),
  Release…. The IR button left the name cell. The list is `position:fixed`, placed by
  `rmenuPlace()` so a scrolling table cannot clip it (this app has shipped that bug
  three times); one open at a time; closed by a pick, a click away, Escape or a
  scroll; reopened on the same player after a redraw (`openNm` in `drawLineup()`).
  `--luacts` is 40px.
- **Fewer outlines**: `--field`/`--fieldln` for inputs (filled, faint edge kept for
  accessibility), `--soft`/`--softtx` for ghost buttons, `.act`, chips and pills (no
  border). Primary and Danger buttons keep theirs.
- **My Team has no Standings sub-view**; the Place card links to League › Standings
  (`.linkbtn`). `STANDBOX.me` no longer draws.
- **The stats bar is one row**: Stats [period ▾] [Per game | Totals] (i) · through …
  The sentence (`prHint()`) shows on the Players list; elsewhere the "i" toggles it
  (`PRINFO`).

## Injury report detail (2026-11-13)

ESPN's roster feed carries only a status and a date. `fetchPlayers()` now also
reads ESPN's league-wide report (`INJURIES`,
`site.api.espn.com/.../nba/injuries`): `injuriesFrom()` (pure, by the id in the
athlete's player-card link or headshot, `athleteIdOf()`) gives `inj = {s, d
("Left Hamstring Strain"), r (expected return), at, note}` and wins over the
roster's bare status. `note` is the latest news line, RotoWire's via ESPN, and is
credited so on screen. `injv` is 2, so a copy cached without the report is
refreshed at once. A failed report fetch keeps the roster status. The OUT chip
reads "OUT · 11/22"; the player card and the News view carry the rest. The
return date is ESPN's estimate and is labelled "expected". Information only, as
before.

### Positions, He's on fire, the payroll table (2026-10-15)

- **Positions everywhere.** `addPosTags()` runs beside `addHeadshots()` (same
  MutationObserver, same element set) and puts a small G/F/C `.ptag` after every
  player name, from `posSet()`. It skips a table whose header already has a Pos
  column (`table.dataset.haspos`), anything inside `[data-nopos]`, and the
  lineup, which draws its own (`posTag()` on the locked/read-only rows, and
  "Name · G/F" in the slot selects).
- **He's on fire** (`fireHtml(t)`): a club's top three by `rtg()` under the stats
  period in front of the viewer — on My Team (`#meFire`, `drawFires()`) and every
  club on League › Clubs (inside `drawClubLive()`). Contracted, off the IR.
- **The payroll ledger is a table** (`drawLedger()`, `#ledTbl`, sortable):
  payroll, cap space (or "over"), room to the hard cap, roster, and a meter from
  $0 to the hard cap with the cap marked — green under the cap, amber over it,
  red past the hard cap. Rows still pick the club.
- **Locked lineup rows** keep headshot, name, position and injury tag on one
  line (`.lurowctl.ro`); the OUT tag used to stretch across the cell.
- **Jam:** `.btn.danger` (Reject, Veto) is red with white text — it was black on
  near-black — and the team KPI cells (`.capgrid`/`.capcell`) are Home-style
  arcade cards with LED figures.

### Watch list, renames by date, offers out of the transactions (2026-10-15)

- **Watch list**: a GM's own free agents to keep an eye on — club box kind
  `watch` (encrypted, cross-device, like notes/projections/the board), canon
  names in `WATCH`. ☆ toggle (`watchBtn()`, delegated `[data-watch]` click) on
  Players › Free agents and on the player card; "My watch list" filter
  (`#faWatch`, and `#faTabWatch` on the offseason class view, where the ☆ sits in each row); a **Watch list table at the bottom of My Team** (`#meWatch`, `drawWatchTable()`: held by, pos, GP, the nine categories and PR under the stats-period bar, sortable, ★ to remove); a ★ `.wtag` beside a watched name everywhere, added by
  `addPosTags()`. Loaded with the other boxes at boot, sign-in and PIN change.
- **Renames apply by date.** `currentName(name, renames, live, at)` only follows
  renames made after `at`. The live journal starts with September test renames
  (N. Daman → Hello …) that were never reversed in the journal, so N. Daman's
  October lineups scored as "Hello". `scoreNight()` passes each lineup entry's
  `at`; `seasonStandings()` and `runScore()` pass the end of the night's date.
- **Offers are not transactions.** `isRosterMove()` (page) and `isMove()`
  (`lib/format.mjs`, the digests) drop kind `trade` entries that are not
  `TRADE EXECUTED` / `Commissioner moved` (offers, declines, withdrawals,
  vetoes) and `sign` entries that are nominations or "may match" notices.

### The waiver wire (2026-10-16)

League rule: claim order worst record to best, reset weekly; a claimed player
plays out the season on a minimum deal, then is a free agent. League decisions:
**every free agent is on waivers until opening night + 7 days**
(`S.cfg.opener`, Commissioner › League settings › Opening night — without it
there is no first-week wire); after that **an in-season release is on waivers
for one day**; claims are processed **once a morning** (`waivers-daily.mjs`,
14:00 UTC, after scoring); the order is **the inverse of this app's own standings as of Monday (nights
through Sunday only), reset every Monday**, ties to fewer points, the first
order (nothing scored yet) is **the auction nomination order**, as saved, and **a club that wins a claim drops to the back
until Monday** ; a full
roster must **name a drop**.

- The rule is pure: `lib/waivers.mjs` (`processWaivers`, `weeklyOrder`,
  `onWaivers`, `allOnWaivers`; `tests/waivers.test.js`). It restates the page's
  hard cap (`committed`, dead money included — an in-season drop frees no
  money), active headcount and the release bar (`barredFrom`).
- I/O: `lib/waiverrun.mjs` reads rosters/settings/standings, writes rosters back
  **with a revision check** (rerun on a conflict), appends the signings and drops
  to the log, records a dropped starter's new lineup, and keeps
  `waivers` = `{week, order, runs}`. `GET /api/waivers` (state), `POST
  /api/waivers?run=1` (commissioner's "Process waivers now").
- Data rides **rosters**: a cut record carries `wv = {from, till, done?, to?}`
  (written by `releaseRecord()` in season; `till` is the league date of the run
  that clears him), and a club's claims are `S.teams[t].claims = [{id,n,drop,at}]`
  — its own, merged per club, **not logged** (private until they win).
- Page: `onWire()`/`wireText()`; Sign becomes **Claim** (`openClaim()`,
  `#dlgClaim`), "Claimed ✕" withdraws; `#faClaims` lists your claims and your
  place in the order; **League › Waivers** (`lg-waivers`, `drawWaivers()`) shows
  who is on the wire and when he clears, the order, recent runs.
- A released man claimed off waivers signs `$min × 1`, **no rights**, `p.wv` set;
  a first-week claim of a plain free agent is an ordinary in-season signing
  (Early Bird before the deadline). Unclaimed: `wv.done='cleared'`, a free agent.

### Trade privacy and the Trade complete card (2026-10-17)

- **An offer is private to its two clubs** — **not the commissioner login, and a
  deputy only in his own offers** (2026-12-14, league decision: no veto of a pending
  offer and no "Execute as commissioner"; the commissioner login proposes no trade
  either, and records a deal agreed elsewhere with the Move tool).
- **The commissioner vetoes an ACCEPTED trade** (2026-12-14): Trades › Completed
  trades (`#tradesDone`, `drawDoneTrades()`, commissioner and deputies only) lists
  executed trades with **Veto and reverse** (`canVeto()`: `hasComm()`, and a deputy
  never on a trade his own club is in). `applyTrade()` writes `tr.undo` (each
  player's entry and each pick's protection as they were); `reverseTrade()` puts
  them back, leaving in place (and naming) a man who has since left the receiving
  club or a pick since used; `vetoTrade()` sets `vetoed` and logs `TRADE VETOED …`,
  which is a public roster move (`isRosterMove`, `logPrivate`, `isMove()` in
  `lib/format.mjs` all read `VETOED`). Roster limit and hard cap are warned, not
  blocked. `offerSeen(tr)` is the rule for
  the Trades tab, the badge, My Team's offer box and Home's Offers card. The log line
  is just "Offer made", with no players named, because the log is exported and
  fetchable. `drawOffers()` lists only offers the signed-in
  club is in, keeping each offer's index in `S.trades` for the buttons.
  `logPrivate(e)` / `logSeen(e)` do the same to the log: a `trade` entry that is not
  `TRADE EXECUTED` / `Commissioner moved` (offer, decline, withdrawal, veto) is read
  by the clubs in its `team` field ("A / B"), so old entries need no migration.
  Home's "Around the league" and the Transactions count go through it. Emails
  already left offers out (`isMove()`) and `/api/notify` only mails the receiving
  club. **An executed trade stays public** — the rosters changed. This is screen-level only:
  `/api/state` has no auth, like the PINs.
- **Trade complete card**: `tradeNews(t)` / `drawTradeNotes()` put a card at the top
  of My Team (`#meTradeNote`) and on the club's own page (`#clubTradeNote`) for the
  two clubs in an accepted trade, until they press Got it
  (`ll_tradeseen_<club>` = resolved time of the last one dismissed, per browser; a
  browser that never dismissed one sees the last three days). Not the commissioner
  login, not a GM looking at another club. The Jam theme makes it an arcade
  call-out (always BOOMSHAKALAKA!, `TRADECALL`; scanlines, slam-in, flashing). The box is rewritten only
  when its HTML changed, or the animation restarts on every poll.

### Phone

Below 640px the tab bar is fixed to the bottom of the screen (`nav#tabs`) and
scrolls sideways when the offseason adds Auction and Rookie draft.

---

## Storage architecture

League state is **split across five Netlify Blobs keys**, not one blob. This is
deliberate: it makes whole classes of write conflict structurally impossible
rather than something the merge logic has to be clever about.

| Key        | Written                            | Conflict handling |
|------------|------------------------------------|-------------------|
| `settings` | rarely (cap, tax, roster, phase)   | last write wins |
| `rosters`  | cuts, signings, trades             | per-club **three-way** merge |
| `auction`  | constantly during a draft          | isolated; bid lists unioned, highest wins |
| `trades`   | offers                             | merged by offer id |
| `log`      | every action                       | **append-only** |

Several keys sit outside the five slices. `mailcount` and `digest` are written
only by the mail functions and never read by the client. `chat` holds the league
chat. `notes-<club>`, `proj-<club>` and `strat-<club>` hold one GM's own work,
encrypted — see "A GM's own work follows him between devices" below.

`KEYS` in `state.mjs` only gates `?key=all` — every other verb takes any cleaned
key, which is what makes those extras possible with no server change.

`GET /api/state?key=all` returns every slice in one round trip.
`PUT /api/state?key=X&rev=N` rejects a stale revision with 409 so the client can
re-read, merge and retry.
`POST /api/state?key=log&append=1` appends server-side with no revision check —
two GMs logging a move at the same instant both survive.

**A bid writes only the `auction` slice.** Do not widen that. It is why bidding
during a live draft cannot collide with someone editing a roster in another tab.

`commit(entry, only)` takes an optional slice list. `sliceGuess()` picks a
sensible default from the entry kind. Pass `['auction']` explicitly for bidding.

### The three-way rosters merge
`mergeSlice('rosters')` compares three copies, not two. `BASE[k]` holds the last
state **the server gave us** — anchored on the first read, on every poll that
applies a slice, and after every successful write — and a club is taken from
`mine` only where mine differs from that base, which is a change I actually made.
A club I did not touch is left as the server has it.

Comparing only mine against theirs meant any club that differed was taken as
mine, so a write from a tab whose copy of another club was a few seconds stale
**silently overwrote that GM's signing**. With no base copy — a first write
before any read — every club reads as changed and the writer wins outright,
which is the old behaviour and the right default for a league never read.

### Polling
Every 4 seconds while an auction is open, 12 otherwise, paused when the tab is
hidden. Only slices whose revision changed are applied.

### A GM's own work follows him between devices
Three things belong to one GM and nobody else: his **notes**, his
**projections** and his **auction strategy board**. All three live in the league
database, so they follow him from phone to laptop.

Projections used to be local-only, and this file used to say not to sync them.
That was reversed deliberately: work typed on a phone that the laptop cannot see
is work done twice. Do not reverse it back without asking.

All three go through one store, `cbox*` — "club box":

| | |
|---|---|
| `cboxLoad(kind)` | local mirror + server copy, newest wins; seeds the server if it is empty |
| `cboxSave(kind,d)` | stamps, mirrors locally, pushes; returns `{ok,synced}` |
| `cboxRefresh(kind)` | fetch only if the server copy is newer — called when a tab opens |
| `cboxPick(local,remote)` | **pure**, and the whole cross-device rule: newer `at` wins, remote on a tie |

Kinds are `notes`, `proj` and `strat`. Each is its own key, `<kind>-<club>`,
outside the five league slices, so none of it rides the payload the auction polls
every four seconds. localStorage mirrors under `<kind>_<club>`, so all three work
with no network and the toast says "synced" or "this device only".

**It goes up encrypted**, because `/api/state` has no auth: AES-GCM under a key
derived by PBKDF2 from the club's PIN, which the client already holds in the
rosters slice, so no new secret is stored and it survives a reload. A league-mate
who fetches `?key=proj-Osborn` gets ciphertext.

Do not present this as real confidentiality. It stops someone reading your work;
it does not stop someone who digs the PIN out of `rosters` first. Same
honour-system bar as everything else here.

Changing a PIN makes the stored copy undecryptable. `cboxFetch()` returns null,
`cboxPick()` therefore keeps the local copy, and `cboxLoad()` re-uploads it under
the new key — recovery, not data loss.

The **commissioner has no club and so no PIN** to derive a key from.
`cboxRemoteKey()` returns null for him, and his own notes and projections stay on
the device. There is nothing to sync them to.

`cboxReadLocal()` reads three shapes: the current `{at,d}`, the board's old
`{at,rows}`, and a bare value from before any of this synced — projections were
written that way for months. The older two come back stamped 0, which loses to
anything on the server and beats nothing at all. Notes have one extra fallback,
the local-only `ll_notes_<club>` key, read once and rewritten into the store.

### Three projection sources, one switch
The header toggle picks what every stats table in the app is showing. `useProj`
means "not raw 2025-26"; `PROJSRC` says which projection is in front of it:

| | |
|---|---|
| `act` | 2025-26 actuals — the record |
| `agg` | the 2026-27 aggregate, the same table for every GM |
| `mine` | that GM's own edits, over the 2025-26 baseline |

`projFor(name)` is the single place that decision is made, and `pstat()` is its
only important caller — everything else inherits. `usingMine()` and `usingAgg()`
exist so the amber "edited" marks stay on a GM's own numbers: on the aggregate
the numbers move but nothing is his, so nothing is marked.

**A table fed by `pstat()` may not name its source in fixed text.** The trade
block's stat column said "Last season" whatever the toggle was set to, and the
trade machine's category swing said "Last season's totals" over aggregate or
projected numbers. `projSrcHead()` is that label as a column heading (`Last
season` / `2026–27 proj` / `My proj`) and `projSrcLabel()` is the same answer in a
sentence. The empty-row placeholders that said "no 2025-26 stats" now say "no
stats on file", because whether a player has a line on file is not a claim about
which season is being shown.

**The player rater used to be the exception and no longer is.** It read `RATER`
directly and was documented as descriptive of 2025-26, so its heading was fixed.
The league asked for the opposite: a GM wants to rank the field on the aggregate
he is drafting against, or on his own numbers, not only on what happened. It goes
through `pstat()` like every other stats table now, `raterPool()` is that pool,
and the `<h2>` is written from `projSrcLabel()` on every draw. There is no table
left in the app that names a fixed season over numbers the toggle can change.

`setProjMode()` normalises its argument, including the old `true`/`false` call
shape, because an unrecognised value silently meaning "some projection" is
exactly the bug worth not having. Anything unknown is `act`.

**`AGG` is a static table, not a feed.** It is the commissioner's own aggregate,
transcribed from a spreadsheet he assembled: LineupExperts' preseason set for the
per-game line, plus Hashtag Basketball's free top-30 for shooting percentages.
The app scrapes nothing. Replace the whole constant when a newer set arrives —
nothing reads anything but its twelve keys.

**Attempts in `AGG` are derived, and that matters.** The source publishes makes
(FGM, FTM) and no attempts, but the league scores FG% and FT% weighted by
attempts, so `FGA`/`FTA` had to come from somewhere: Hashtag's projected
percentage where it has one (30 players), otherwise the player's own 2025-26 rate
(305), and the pooled rate of everyone else (.474 / .787) for the two with no
2025-26 attempts on file. So a player's shooting *volume* is projected; his
*efficiency* is last season's unless Hashtag says otherwise. Do not present the
percentages as projected.

337 of the 390 players in `RATER` are covered; the rest fall back to their
2025-26 line, which is just what `pstat()` does with any missing key. Players in
the source who are not in `RATER` were dropped — there is no row to show them in.

### A contract is money against a named season
`p.y` used to be a four-slot array where `y[1]` meant "the season being built or
played" and `y[0]` the one before it. **The window WAS the model**, and nothing
ever moved — so contracts never progressed, tenure was measured against a league
year that never advanced, and a release stamped with the current season could
never lapse, because the season it compared against was frozen.

A contract is now a **map from season to money owed**:

    p.y = {'2026-27': 5.00, '2027-28': 5.25}

A season with nothing owed is simply absent. That makes advancing the league the
cheapest operation in the app rather than the most dangerous: it is
`S.cfg.season = the next one` and **no contract is rewritten**. There is no
destructive shift to get wrong, running it twice cannot age a roster twice, it is
reversible by setting the year back, and a season already played keeps its
numbers instead of falling off the end.

| | |
|---|---|
| `seasonKey(v)` | anything → `'2026-27'`; the seed's en dash, a hyphen, a bare year or a number |
| `seasonAt(k,n)` / `seasonNext` / `seasonPrev` | walk the calendar |
| `curSeason()` | the season the league is on |
| `normContract(y,cur)` | array **or** map → map; shape-driven and idempotent |
| `salIn(p,key)` / `salNow` / `salPrev` / `salOff(p,n)` | what he is owed, when |
| `contracted(p)` | owed something in the current season — **the "is he signed" predicate** |
| `yrsLeft(p)` | seasons still owed, counting this one |
| `termFrom(price,years)` | a run of seasons from now — what a signing writes |

**Never index `p.y` positionally again.** `salNow(p)` replaced 72 uses of `y[1]`
and `contracted(p)` most of them. The four-slot array is still *read* —
`normContract()` converts it — because the live blob is full of them until each
club is next written, and `tests/test.js` deliberately keeps a case proving it.

**In the offseason `curSeason()` is already the season being BUILT.** The 2026
offseason carries `'2026-27'`, which is why an auction signing writes that season
and not the one just played. So the cycle is: play 2026-27 → close to the
offseason → **advance the year** → auction and draft for 2027-28 → open it.

`normCfg()` canonicalises `S.cfg.season`, or the header would change punctuation
the first time the league rolled and a hand-typed season would not match the keys
on a contract.

### Advancing the league year
`rollSeason()` on the Commissioner tab. `rollPreview()` is **pure** — it computes
what would change without writing — and the confirmation says it: how many deals
owe nothing in the new season and become expiring, how many players reach
`birdYears()` completed seasons, how many release bars lapse, how much dead money
comes off.

**The roll writes `S.cfg.season` and nothing else**, so `unrollSeason()` steps it
straight back and restores everything exactly. Getting there needed dead money to
stop being a stored flag: `c.live` is now only the *fact* that a release was made
mid-season, written once at the cut and never mutated, and `stillCharged(c)`
derives whether it is on the cap — an in-season release, in the season the league
is on, while that season is live. Clearing that flag was the one destructive
thing the roll did.

Everything else follows from the same data being read against a different year.
Bird vests because `leagueYear()` finally moves; contracts expire because the new
season is absent from the map. Nothing is migrated.

**"Reset to the original spreadsheet" is not an undo for the roll.** It restores
the rosters and deliberately keeps the commissioner's settings — cap, tax, PINs,
deputies. The league year is one of those settings, and `SEED`'s contracts are
keyed to the season it was written in, so handing them back a year later left
every one of them reading as expired. The reset therefore restores the year with
them and says so in the confirmation. To undo an advance, step the year back;
the reset also wipes every transaction.

### The roster limit is on ACTIVE players
**15 active, 1 injured-reserve slot.** That is the rulebook's "sixteen men, and
only while one of them is hurt", and it works because `headcount()` has always
excluded the IR. `S.cfg.roster` is therefore the *active* limit, not the number
of bodies — `signPlayer()` and `validateTrade()` both already read it that way.

The offseason has no injured reserve at all, so the same number means 15 flat.

**Activating a man off the IR when the club is full is a swap, not a move.**
`toggleIR()` hands off to `openSwap()`, which asks which active player goes and
runs him through `releaseRecord()` — the release factored out of `cutPlayer()` so
every path that drops somebody writes the same `cuts` entry and carries the same
waiver rules. The release happens *before* the activation: the other order leaves
the roster illegal for the length of a statement, and a merge or a poll reading
it in between would see a club one over.

**An IR swap needs no release** (2026-11-18). Activating a man onto a full roster
opens the same dialog, but its first group is *Move to the injured reserve*: the
active players, those ESPN lists as out first, with the report; a man whose game
has started is left off. *Release* is the second group, and the button turns to
the red Release and activate only when a release is picked. Putting a man on a
full IR asks to swap him with the one there. Both go through `irSwap(team,
outIdx, inIdx)`: one write, the counts unchanged, the man going on loses his
lineup spot in the same save.

**Closing the season empties the IR**, which can leave a club at 16 active. It is
told, not fixed — which player goes is the GM's call, not the commissioner's. The
same step drops every stored lineup, since there is no season to have one for.

A league saved before any of this carries the old 16-and-2. `drawAdmin()` shows a
banner when `roster !== 15 || ir !== 1` rather than rewriting a commissioner's
settings behind his back.

### Nightly lineups
Once the season is live a club does not play everyone it owns. **Fifteen slots
start**: one C, four G, four F and six UTIL (`SLOTS` / `SLOTIDS`). Everyone else
is on the bench; the injured reserve is separate again.

Eligibility is `posSet(name)` — the roster entry's `p` read as a set of G/F/C.
The sheet writes `"G, F"`, `"F, C"` and one stray `"PG"`, so a two-letter guard
or forward reads as its family. `slotOk(id,name)`: UTIL takes anybody, every
other slot wants its own letter.

The lineup lives on the club, `S.teams[t].lu = {d,s}`, so it rides **rosters**
and merges per club — two GMs setting lineups at the same instant cannot
collide. `d` is the night it was last set and is informational: **a lineup
carries forward** until somebody changes it, which is what a GM on holiday needs.
Locks are computed from the clock, never from `d`.

**Only a started player's stats count for the night, and that accrual is NOT
built.** It needs the nightly stats feed. Everything up to that line is here, and
the screen says so rather than implying the standings move. When the feed lands
it reads `startedOn(club)` and adds the night's box scores; no screen has to
change. `clubTotals()` and `fullTotals()` are untouched and still count every
signed player, because there is nothing daily to count yet.

**The lock is per game, never league-wide.** A player freezes the moment *his
own* game tips off: a five o'clock game locks that man at five and leaves his
team-mate on a half-seven game free for another two and a half hours. So the
lock hangs off the NBA club, and `NBATM` is what turns a player into the club
whose game it is.

    S.cfg.sched[day][NBA team] = 'HH:MM' in league time

`tipOf()` finds a player's game, `lockOf()` compares it to the clock. A club with
no line is not playing — nothing of his locks. A full timestamp is still parsed,
so anything written before this keeps working.

**Tip-off times arrive on their own.** `/api/schedule` (`schedule.mjs`) reads the
NBA's own published schedule —
`cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json` — condenses it to
`day -> club -> "HH:MM"` in league time, and caches that in the `nbasched` blob.
The source file is several megabytes and changes rarely, so it is fetched at most
once a day and only the derived ~30KB is kept. The client fetches one day at boot
and again when the league date rolls over. Nobody types anything in.

Every failure returns 200 with empty `tips` and a `reason`, exactly like the mail
functions: a missing schedule degrades to "nothing is locked", never to a broken
lineup screen.

`tipFor(team,day)` resolves a club: **the commissioner's override first, then the
feed**, and it looks a code up both ways. The workbook writes six clubs shorter
than the NBA's tricodes (`SA`/`SAS`, `GS`/`GSW`, `NY`/`NYK`, `NO`/`NOP`,
`UTAH`/`UTA`, `WSH`/`WAS`) and `TRICODE` folds them together rather than editing
336 rows of `NBATM`.

The commissioner's box is therefore an **override**, not the way tip-offs arrive:
one club per line to correct a wrong time or run a night the feed is down, and it
beats the feed for that club and nothing else. An unparseable line is reported
and dropped rather than silently ignored — a line nobody notices is a club that
never locks.

With nothing on file `lineupNote()` says so, and distinguishes "no games tonight"
from "could not fetch". Do not make the screen imply a lock that is not there.

A locked player is rendered as text, not a disabled control — there is nothing
the GM may do with him, and a dead select invites a click. `clearLineup()` and
`autoLineup()` both step around locked men rather than failing. An unlocked
starter whose game is still to come shows the time instead, so a GM knows his
deadline without doing the arithmetic.

**The row is a stat table, not a list of names.** One grid shared by the header
and every row, so the nine categories line up as columns: PTS, REB, AST, 3P, STL,
BLK, TO, then FG% and FT% last because they are rates and everything else is a
count.

**The table is capped at 1040px, not stretched to the page.** That cap is what
makes the rest work: a per-game number is four characters, so the stat tracks are
held to 60px, and the name takes the slack. Stretch the table to a 1300px screen
and one of two things has to give — either the stat columns bloat to 90px of
white space around "27.7", or the name track stays capped and strands the row in
a void between the dropdown and PTS. Both were tried; the cap is the fix.

`.lurowctl .luname` carries `min-width:120px` and ellipsises. Without a real
minimum it collapses to one letter per line the moment a control beside it wants
room — the bench row has a name, a position tag, a Start select and an IR button
in one flex line, and "Shai Gilgeous-Alexander" set vertically one character at a
time is what a `min-width:0` there looks like. `luLine()` reads `S.daily[day][player]` when
the feed writes one and falls back to the per-game line until then; a live number
renders amber so the two can never be confused.

**Lineup, bench and injured reserve are one stacked table**, not three boxes in
two columns. They share the `.lurow` grid, so the nine stat columns line up all
the way down and a GM reads who is in, who is out and who cannot play as one
thing. Each section gets its own header row and its own chip — the slot letter,
`BN`, or `IR`.

Every row carries the moves that make sense from where it is:

- a **slot** row: the eligible-player select, plus **IR** for the man in it
- a **bench** row: a select of the open slots he actually fits, plus **IR**
- an **IR** row: **Activate**, which is `toggleIR()` and therefore opens the
  release swap when the club is full

No open slot fits a bench man and it says so rather than offering a control that
cannot work. **Start all** fills every open slot from the bench, scarcest first;
**Bench all** is its opposite.

**Moving a man to the IR clears his slot in the same write.** Leaving it filled
would start a player who cannot play. A locked man cannot go to the IR either —
his game has started and the injured reserve is not a way around that.

`drawMe()`'s club switch redraws the lineup as well as the roster. The lineup
block reads `meTeam()` but `render()` owns it, not `drawMe()`, so the
commissioner switching clubs used to leave the previous club's lineup on screen.

**The in-season header drops three cells** — average historical place, categories
at a winning level, and the mid-level exception. They are offseason
roster-building numbers; once games are being played they are noise above a
lineup.

**The IR sorts to the bottom of My Roster whatever the sort is set to**, and
carries `tr.isir` for the dimming. A man who cannot be started is not competing
with the ones who can.

**Three tabs are offseason-only** (`OFFSEASON_TABS`): the auction, the free agent
classes that feed it, and the rookie draft that follows it. `markPhaseTabs()`
hides them once the season is live and moves anyone standing on one somewhere
real — a hidden tab whose panel is still open is worse than either state.

### Free agency is a season activity
In the **offseason** a club adds players by winning them at auction or drafting
them, so a GM signing a free agent directly would be going round the room. Both
paths refuse him: the Sign button on My Team's free agent list only appears when
`canSignFA()` is true, and Quick sign's Record is disabled. The commissioner is
not bound by either — his tools exist to make the ledger match reality, including
recording what the auction did.

**In season** a GM signs from the free agent list on My Team. Every such signing
is one year at `S.cfg.minSal`, and the calendar decides the rights:

- **before `S.cfg.deadline`** — Early Bird. The club finishes the year with him,
  which is what the rulebook asks of Early Bird.
- **after it** — nothing. A rental: one year, no rights, gone in the summer.

`deadlinePassed()` compares league dates. With no deadline set nothing has passed
it, so every in-season signing earns rights — which is the safer default when the
commissioner has not said otherwise.

`signPlayer()` takes an optional `{bird, why}`. Only the in-season path passes it;
the auction and the draft set `p.b` themselves, so everything else leaves it
alone.

**Quick sign is the same signing, not a second one.** `v-draft` is in
`SEASON_TABS` and is hidden in the offseason, the mirror of `OFFSEASON_TABS`.
There is no salary or term to type: an in-season signing is one year at the
minimum and the calendar decides the rights, so the form shows fixed terms and
calls `signFA()`. The free inputs it used to carry invited a deal the rulebook
does not allow.

**My Team's free agent table is not in a `.scroller`.** Its Sign button is the
last cell, and `.scroller table{min-width:760px}` inside `.twocol` put that cell
60-220px past the right edge at every screen size — the button rendered, bound
its handler and could not be reached. It runs full width under `.rosterwrap` with
the impact card below. This is the third time that combination has hidden an
action column; the first two were My Roster's Cut and the Builder's Drop.

### Bird rights are earned, not written down
Three seasons with one club. It does not matter how he arrived — a free agent
pickup, the rookie draft and the auction all start the clock — and the rights
**travel with him in a trade**. Any other way of changing clubs starts it again.
That is what `p.acq` records, and it is why the year acquired sits on every
roster entry.

So tenure is the answer and the spreadsheet's rights column is not:

| | |
|---|---|
| `leagueYear()` | the first year of `S.cfg.season` — `'2026–27'` is 2026 |
| `tenureOf(p)` | seasons with his current club, or **null** when `acq` is missing |
| `birdRight(p)` | `''`, `'Early'` or `'Yes'` — **the predicate every caller must use** |
| `birdKind(b)` | still reads the free-text label, and is now only a helper |

Tenure is **completed** seasons, `leagueYear() - acq`, which is why a 2024
signing has two in the 2026-27 league year and three once it rolls to 2027-28 —
advancing the year is what vests Bird, and `rollPreview()` counts who.

`birdRight()` returns `'Yes'` at `birdYears()` seasons or more, whatever the
label says. Below that a label of `Yes` buys **nothing** — `rightsOf()` reads
`birdRight()`, so a phantom Bird no longer widens `bidCeiling()`. `p.b` is still
read for **Early Bird**, which is a mid-season signing before the deadline and
has nothing to do with three years.

**Rights never follow a free agent to a new club** (2026-11-18). `signPlayer()`
clears `p.b` when it moves an expiring man from another club, as the auction does:
eleven 2026 auction winners arrived carrying their old club's `Early` or `Yes`, and
Early Bird is read straight off the label, so three of them handed the new club an
exception it never earned. Re-signed by his own club, he keeps it. The live labels
were corrected the same day (logged as one edit).

The one exception is an entry with **no acquisition year at all** — twelve in the
seed. Tenure cannot be computed, so the label is all there is and it is honoured,
which errs towards leaving a club the rights it believes it has.

**The seed disagrees, loudly: 63 players marked `Yes` have served under three
seasons.** They are not rewritten. `birdMismatch()` lists every row where the
column and the earned answer differ and `drawAdmin()` banners it, the same choice
the roster-size banner makes — the fix is the year acquired on the edit dialog,
not the code guessing. Trades preserve `acq` because `applyTrade()` moves the
whole entry; `signPlayer()` stamps `leagueYear()` on a player arriving from
another club, and the league year is used everywhere rather than
`new Date().getFullYear()`, so a January signing belongs to the season it was
made in.

### Bidding lives on the auction tab
The controls used to sit on My Team, two tabs from the bid history, the money left
and the player on the block — a GM bidding was reading one screen and typing into
another. `bidControls()` fills `#bidBox` on the auction tab and `drawAuction()`
draws it every pass, because the four-second poll rebuilds that panel and a handler
bound to a thrown-away node is the oldest bug in this file.

**My Team keeps the impact card**, which is what it was always the right home for:
what the player would do to *your* club at the current price, plus the strategy-board
row and a button to the auction. It does not duplicate the controls.

`ceilWhy(team,name)` is pure and returns the ceiling **and the one sentence saying
which wall it is** — the soft cap, the hard cap, the exception, a release bar or a
full roster. "You may bid up to $9.00" alone left a GM guessing. Nothing a GM reads
calls the hard cap a luxury tax any more; the settings field and the club page say
"hard cap".

**The bid log records every step.** `auto`/"automatic" is gone. A max is a bid *up
to*, so the club setting one is on record at the price it takes even when a rival's
higher max answers in the same instant — without that entry the rival's two lines
read as one club bidding against itself, which is exactly what was reported. The
nomination form carries an optional **max bid**, checked against the same ceiling
any bid is.

### Awarding is the commissioner's, not the room's
The GM who nominated a player used to be able to close his own lot, which let him
end the bidding the moment he was in front. **Only `hasComm()` sees the Award
button**, and `closeAuction()` refuses anyone else. Everybody else gets a line
saying the commissioner awards him when the bidding is done.

An award goes one of two ways: the winning club signs him, or he is
**restricted** and the club holding matching rights is asked first.

That question is put to *that GM in the app* — not answered on his behalf by a
`confirm()` in front of the commissioner, which is what it used to be. He is the
one with the decision and the commissioner is not sitting next to him. So the lot
parks in a third status, **`match`**, until he answers:

    open  ->  match  ->  closed

`placeBid()` only accepts `open`, so nobody can slip a bid in while the rights
holder is thinking, and `mergeSlice('auction')` ranks the three so a further-along
copy beats a stale one outright rather than being decided on bid count.
`matchOffer()` is the pending offer; `canAnswerMatch()` is the rights holder **or**
`hasComm()` — a GM who has gone quiet cannot hold the room up for ever.
`answerMatch(true|false)` resolves it.

**Nothing is written unless the contract fits.** `signBlock(team,name,price)`
returns the one-sentence reason a club may not put that deal on its books, or
null. It is asked before every award *and before the match is even offered* — a
club that could not honour the contract is never asked to match; the lot goes
straight to the winner and the log says why. It enforces the same rules
`signPlayer()` does (waiver restriction, roster limit, hard cap, `bidCeiling()`);
keep the two in step.

`awardTo()` is the single write, and it passes `{force:true}` to `signPlayer()` —
the only caller that does. That skips `canEdit()`, because the actor has already
been established (a commissioner or deputy awarding, or the rights holder
declining and so sending the player to somebody else's club) and the contract has
already been checked.

### The auction room has to be opened before anything can happen
The rookie draft always had this — nothing is on the clock until the
commissioner opens it — and the auction had nothing at all. From the moment the
offseason began, any GM could put a player on the block and the bidding was
under way: days early, by accident, and with no way to say "not yet". The two
are the same problem and now carry the same lock.

| | |
|---|---|
| `S.cfg.auction` | `{open, closed}` — **settings**, like `S.cfg.draft`: commissioner input, written rarely, last write wins |
| `aucOpen()` | may anybody nominate or bid |
| `aucClosed()` | over, as against not started — a GM waiting for the auction and one who missed it are asking different questions |
| `aucShutWhy()` | the one sentence every refusal prints |
| `setAucRoom(open,closed)` | the single writer; logged |

`nominate()` and `placeBid()` both check it **first**, before any of the rules
about *who* may act — those answer a different question. The screens do not draw
a control that would refuse: with the room shut the nomination form is not
rendered at all, `bidControls()` empties `#bidBox`, and the panel says which of
the two states it is in. A dead control invites a click.

**`closeAuction()` is not this.** It awards the player on the block and always
has; the room switch is `setAucRoom()`. Do not merge them — awarding stays
available with the room shut so a lot in progress can always be finished.

**Closing with a player on the block is refused**, because bidding would stop
while the lot sat there unresolved. Award him or cancel the lot first.

**A missing key means shut — with one exception.** A league that has never seen
this switch reads as shut, which is the entire point of it; but an auction
already mid-lot must not freeze the first time this ships, so a live
`open`/`match` lot reads as open. That is `aucOpen()`'s fallback and it is why
nothing had to be migrated in `normCfg()`.

**Opening either one now confirms**, and the confirmation says what actually
becomes possible — how many clubs can nominate and who is on the clock, or how
many picks go live and whose pick it is. The draft's Open was the one switch on
that page that took no confirmation, which is exactly how a draft starts three
days early.

### The commissioner can fix anything in a live auction
Built on draft day, 2026-10-09, after asking how a live auction could break.
Every one of these is `hasComm()` (so a deputy too), logged, and lives on the
auction tab's **Commissioner controls** strip (`drawNomAdmin()`) or the lot itself:

| | |
|---|---|
| **Acting for** (`AUCAS`, `aucActor()`) | nominate and bid for any club whose GM has dropped off. `bidControls()` and the nomination form read `aucActor()`, not `me` |
| **Back one / Skip one** (`nomShift()`) | move the clock by `S.cfg.nomAdj`, added to the log count by `nomPos()`. Saving the order resets it |
| **Put on the clock** (`nomSetClock()`) | that club's next turn in the snake from here |
| **In the nomination cycle** (`S.cfg.nomOut`, `nomSkip()`) | a club taken out is skipped like a full one — GMs who fill up leave early. It may still bid |
| **Cancel the lot** | now asks whether to give the nominator its turn back (`nomShift(-1)`) |
| **Remove top bid** (`removeTopBid()`) | the top club's whole run of entries and its max, then proxies re-resolve |
| **Undo this award** (`undoAward()`) | player back where he was (pool, or the roster he was expiring on), mid-level refunded, lot reopened with its bids. `awardTo()` writes `a.undo` first |

**The merge had to learn about both of the last two.** Each browser keeps its own
copy of the lot and `mergeSlice('auction')` unions the bid lists, so a removed bid
came straight back from any stale copy. `a.removed` (bid ids) and `a.voided` (max
amounts) are tombstones the merge filters on; `a.reopen` is a stamp that lets a
reopened lot beat the stale `closed` copy every other browser still holds, which
the status ranking alone would prefer.

Beyond the auction the commissioner already had: assign any player to any club at
any salary (warns, never blocks), edit any contract, move and cut for any club,
answer a restricted match for an absent club, undo any rookie pick, open and close
both the auction and the draft.

### An auction signing's length is set afterwards
The auction decides a price, not a term. An award writes one season (two on the
exception) and stamps `p.auc` with the offseason; the winning GM then sets the
length and any team option with the **Length** button on My Team or the club page
(`openTerm()`), as often as he likes **until the commissioner locks them** —
`S.cfg.termLock`, the Lock / Open switch on the Commissioner tab's auction-lengths
list (`setTermLock()`, `termLocked()`). It used to close when the season went
live; the league made it a switch on 2026-10-13. The commissioner (or a deputy) can do it any time and is the
only one who can attach a **player option**. The 2026 auction ran before `p.auc`
existed, so `auctionSigned()` also finds winners in the log ("Won <name> at $x"),
and only while the contract still starts this season.

- Up to four seasons; a minimum contract two (`termMax()`). The mid-level's
  under-the-cap two-year limit is noted in the dialog, not enforced.
- Raises are applied, never typed (`escalated()`): nothing under $4.00 moves;
  from $4.00 each later season adds the same raise, 4.5% of the first year (7.5%
  with Bird rights), rounded up to $0.25, never compounding. The seed agrees
  (Holmgren 35.00, 36.75, 38.50, 40.25).
- **Each option season is marked where its salary is** (2026-11-16): `optSeasons(p)`
  is the tail `optYears(p)` seasons owed; `salMark(p,n)` writes a salary with a TO /
  PO / RO chip on an option season, used by the club page, the commissioner's
  table, My Roster's and the lineup's Contract views. The name tag and the Option
  columns name the seasons ("Team option 27–28, 28–29", `optText()`), not "×2".
- **Options are always the tail of a deal**: one option season, or two in a row,
  and never a guaranteed season after an option one. `p.on` is the count (2, or
  absent for one); `optYears(p)` reads it. The first season is being played, so a
  two-year deal can carry one option year and three or more can carry two.
- Declining (`declineOption()`) works in the offseason before **any** option season
  and voids that season and everything after it. A player option is declined by
  the commissioner, since it is the player's call. The Edit dialog has an
  **Option years** select for correcting any contract.

**The commissioner tab lists every auction signing** (`drawTermAdmin()`): length, option, and **Set / Not set**, with a "waiting on" count
per club and a Length button on each row. "Set" is `p.tset` — the GM saved the
dialog this offseason — so a one-season deal he means to keep must be saved once
too. My Team shows the GM the same reminder above his roster.

### The auction nominates on a snake
`S.cfg.nomOrder` is the commissioner's round-one order. Round two runs it
backwards, round three forwards again, so the club at each end nominates twice in
a row — a snake. `nomSlot(i)` is the pure function; `nomOnClock()` is what the
screens read.

**Empty seats are held back from the hard cap only.** `bidCeiling()` reserves a
minimum for each other empty seat against the $200.50 hard cap, which nothing
beats. It used to reserve them against the soft cap too, but minimum deals are
one of the ways over the soft cap, so a club may spend all its room on one
player — that understated every bid by a dollar a seat (fixed 2026-10-09).

**How far through the order we are is counted from the transaction log**, not
stored. Every nomination writes one line, so `nomCount()` reads the append-only
record of what actually happened — **counting only nominations since the order
was last saved**, so saving the order restarts the snake from the top. It once
counted every nomination ever logged, and twelve test nominations from September
started the real auction twelve places in. There is still no counter to drift,
and two GMs cannot race it.

**A full club is skipped, not waited on.** It cannot sign anybody, so blocking the
room on it would stall the auction; `nomOnClock()` walks forward to the first club
with space and reports how many it stepped over. With every club full there is no
clock and the auction is over.

With `nomOrder` empty, nomination is the free-for-all it was before — that is the
migration path, not a bug.

### An expiring contract is a free agent
He is sitting on a roster this minute, but nobody has committed a dollar to him
for next season, and that is the only test the auction, the strategy board and
`faPool()` have ever used. Three functions say it in one place:

- `signedClub(name)` — the club with salary on him for next season, or null.
- `liveClub(name)` — whichever club carries him on its sheet today, expiring or
  not.
- `isFreeAgent(name)` — no `signedClub`. This is the predicate every "is he
  available" question must use.

`ownerOf()` renders the two together: `Osborn`, `Coulter (expiring)`, or
`Free agent`. `ownerLabel()` is the same in the lower case the player cards use.

The what-if roster's "free agents only" filter used to mean *unrostered*, which
hid every expiring player from the one screen built for planning around them.

**None of this reads `RATER`'s `t` field.** That is the club stamped on a player
when the 2025-26 numbers were transcribed; it does not follow a trade, a signing,
a cut or the draft. A screen showing `p.t` is showing last season, and the
Players tab, the projections table and all three player cards were doing exactly
that.

The commissioner's player table is the deliberate exception, and for a different
reason — see below: an expiring man is already listed under his club there, and
a second row would let the commissioner edit two of him.

### One free agent pool, read by every screen
`faPool()` is the single definition of the free agent class, and `stratPool()`
and `freeAgents()` both agree with it: a player counts as taken only when `y[1]`
is set, so the ~44 players in the last year of a deal are available even though
they sit on a roster today.

They did not always agree, and the three ways they diverged are worth knowing.
My Team read `faPool()`, which filtered `RATER` by **raw name** — so the two
spellings of Poeltl read as two players — and never saw an undrafted rookie,
because rookies are not in `RATER`. `freeAgents()`, which the Free agent classes
tab reads, pushed every expiring roster entry without asking whether the same
canon player was signed somewhere else, so Poeltl was a free agent there and
nowhere else. The two screens listed different people.

`faPool()` now returns `RATER` filtered through `canon()`, plus
`undraftedRookies()`, in RATER row shape. **A player with no box score carries
`g`, `s` and `tot` as null** — that is what `hasStats()` is for, and any table
reading `p.s.PTS` directly will throw on a rookie. `statVal()` is null-safe.
Rookies sort last everywhere, having no rating, so the free agent datalists are
deliberately uncapped: a `slice(0,300)` hid the entire class. Victor Wembanyama is Coulter's restricted free agent and
belongs on a rival's board with a note that Coulter gets to match.

`stratPool()` used to exclude anyone on any roster at all, which hid every
expiring contract — the board only ever showed unrostered players, and the pool
was 252 instead of 296. Do not reintroduce that. A player leaves the board when
someone commits salary to him for next season, not when he appears on a roster.

**The board's own row follows the player onto My Team.** When a lot is open,
`drawBidPanel()` carries `stratBidNote()` under the ceiling boxes: where the
player ranks, the priority, the max the GM wrote down and his comment, plus a
red line when the bidding has reached or passed that max. `stratRowFor()` is the
pure lookup and matches through `canon()`, because the board holds the name he
typed and the lot the spelling the nomination used. It is silent for a player he
never wrote about — a GM is not told that he wrote nothing — and for the
commissioner, who has no board. **Nothing is read back out of it**: the max is
still a note, never an automatic bid, and opening My Team now calls
`refreshStrat()` for the same reason opening the auction does.

`stratHold()` tags each board row with the club that holds him and what it holds
him with (Bird, Early Bird, restricted), so the ranking is read against the
matching right. Both sides go through `canon()`; without it "Jakob Poetl" and
"Jakob Poeltl" read as two different players.

---

## League rules the code enforces

These come from the league rulebook. Several were implemented wrong on the first
attempt — check the rulebook before changing any of them.

**Salary cap** is soft ($165.00). Exceed it only via Bird rights, Early Bird, the
mid-level exception, or minimum contracts.

**Luxury tax** ($200.50) is a hard cap. Nothing beats it. Not Bird rights, not
anything.

**Bird rights**: three seasons with one club without clearing waivers or changing
teams as a free agent. Lets the club exceed the *cap* to re-sign its own player.
Travels with the player in a trade.

`p.b` is free text off the original spreadsheet: `Yes`, `Early`, `Min`, `MLE`,
`EBR`, `No`, empty. Read it through `birdKind()`, never directly. Only `Yes` is
full Bird rights; `No` and empty are *nothing*. The code used to treat any
non-empty string as Early Bird, which handed a $7.00 over-the-cap exception to
the three players marked `No`. The remaining labels describe how the club signed
him and are still read as Early Bird — that may or may not be right, and the
commissioner's player table is where the data itself gets corrected rather than
the code guessing.

**Early Bird**: signed mid-season before the deadline, finished the year on the
roster. Worth $7.00 over the cap.

**Restricted free agents**: only players who finished the final year of a team,
player, or rookie option. Their club sits out the bidding, then decides whether
to match. All cap rules apply to the match. `rfaSitsOut(team,name)` is the
rule: `placeBid()` and `nominate()` refuse the rights holder and its bid panel
says why instead of showing controls. Before 2026-10-09 nothing enforced it, so
the rights holder could bid, win outright and skip the match.

**Declining a team option** is not a cut. In the offseason before an option year,
`declineOption()` voids that year and any after it, and clears `o` and `p.on`. The player stays on the roster
as an expiring player: an **unrestricted** free agent whose club keeps any Bird
rights. There is no release record, so no bar on signing him back. Releasing a
player who has an option instead goes through the normal cut rules, and the Cut
confirm says so.

**Mid-level exception**: $5.50 over the cap by default, and the commissioner sets
the figure (`S.cfg.mle`). It is **a pot, not a coupon** — it splits across as many
players as it covers, so what is tracked is the money **left**.

| | |
|---|---|
| `mleAmt()` | the league's figure; `MLEDEF` ($5.50) when unset |
| `mleLeft(t)` | dollars remaining — legacy `mle===false` reads as 0, a missing key as the full amount, so nothing migrates |
| `capRoom(t)` | room under the **soft** cap — the cap less what is committed, **nothing held back** |
| `mleLane(t,name,price,declared)` | is this deal on the exception rather than on cap room? |
| `mleCost(price)` | what it costs the pot — **the whole contract** |
| `mleTied()` | the clubs level with the standing bid on declared MLE bids |

**The exception is a LANE, not a top-up, and this was got wrong first time.** A
club signs a player out of its cap room **or** out of the exception, and the
exception caps that one contract: $5.50 buys a $5.50 player, and a club $20.00
under the cap **cannot pay $25.50 by adding the two together**. `bidCeiling()`
therefore takes `max(room, mleLeft)`, never their sum. What the exception does buy
is the right to spend its whole balance **above the salary cap** — the full amount
may go into tax territory, and the hard cap still binds.

**A deal is on the exception when the GM declares it, or when cap room cannot
reach the price** and there is no other lane (`mleLane()`). Either way the **whole
contract** is charged to the pot (`mleCost()`), which is what makes the exception a
per-player limit rather than headroom, and the contract runs **two seasons flat**
(`termFrom(price,2)`).

**The declaration counts on its own, room or no room.** It used to also require the
price to exceed cap room, which is what broke the tie rule below: two GMs who both
ticked the box and both bid the exception in full could not level each other if
either had room — the one case the rule exists for.

**The signing is stamped with the offseason that paid for it**:
`p.mle = {s:'2026-27', amt:4.00}`, written by `signPlayer()` so every path that
signs writes the same shape, and cleared there when a signing does not use the
exception. The contract runs two seasons, so a year later the money alone no
longer says where it came from — the stamp is how the ledger still answers "why
is he on the books over the cap". `tags(p)` renders it as `MLE 2026-27` on every
roster row, and `leagueCSV()` carries `mle_season` and `mle_amount`.

**It is deliberately NOT `p.b='MLE'`.** `birdKind()` reads every non-empty label
that is not `Yes` as Early Bird, so putting it there would hand the club a $7.00
over-the-cap exception it has not earned — the exact fault the `p.b` note above
was written about.

**The stamp does not travel with the player.** `unlist()` drops it alongside the
trade-block flag, for the same reason: the exception was the *old* club's pot and
was debited from it, so carrying the mark across would say the new club spent an
exception it still holds. The two-season contract is his and does travel.
The checkbox on the bid form declares intent so the GM sees the consequence and so
the levelling rule below is available — it is not what makes it an MLE deal.

**It beats the soft cap and nothing else.** `bidCeiling()` computes `hard` first and
every branch is clamped to it, so the $200.50 hard cap is still absolute.

**Every tie at the price goes to the coin flip, but GMs cannot tie on purpose**
(league decision, 2026-10-09). `mleTied()` (the name is historical) returns every
club level at the price, however it got there: two identical proxy maxes now end
level instead of going to whoever set his first, and two clubs bidding the same
amount at the same instant from different devices both survive the merge. The
leader may raise to break a tie. **There is deliberately no Match button**, and a
typed bid equal to the standing one is refused unless it is the mid-level level
below — matching is not a strategy the league wants. The flip winner signs in his
own lane: one season out of cap room, two on the exception.

**Two clubs on the exception cannot separate themselves by a quarter** — the pot is
the same size for both and neither may go past it — so a mid-level bid may
**level** an existing one rather than raise it. `placeBid()` allows the equal bid
only when **both sides are on the exception**; the lot then carries a tie, and
`closeAuction()` flips a coin at the award — nothing in this app is random until a
person presses a button — and writes the flip into the bid log. Only the winner's
pot is debited.

**Only the club doing the MATCHING has to be on the exception.** It cannot raise —
the pot is the whole of its money — so a standing bid at or under the exception
figure is levellable however the leader is paying for it, cap room or exception.
`mleReal` is that test for the club bidding, and `placeBid()` has already refused
an amount its own pot cannot cover.

**The flip line carries the WINNER's lane, not a blanket `mle:true`.** Marking it
outright turned the club paying out of ordinary cap room into a mid-level signing
the moment it won the toss — two seasons, and its whole exception drained for a
player it had the room for. A cap-room winner signs one season with no stamp and
an untouched pot; the exception club signs two and pays.

**A refusal whose remedy is past the club's own ceiling is not an answer.** "Bid
must be at least $5.75" went to a club whose entire ceiling was $5.50. `placeBid()`
says what it actually has, and points at the box when matching is the move it
wants.

**The declaration belongs to the club for the lot, not to a bid entry.** `a.mleOn`
is that record. It used to live only on the bid, and levelling read `a.bids[0]` to
find the standing one — but that is a *log line*, and `mergeSlice('auction')`
unions the two clients' lists and sorts them, so with two clubs level the entry at
index 0 is arbitrary; a proxy raise wrote its own entry with no declaration at all,
which left a genuine mid-level leader unmarked and unlevellable. `mleOnFor()` is
the durable answer, `resolveProxies()` marks a raise with the club's standing
declaration, the merge carries `mleOn`, and `renameClub()` moves it.

The merge sorts bids by **amount then the clock**, so two clubs level at the same
figure keep the earlier one as leader instead of flipping on a poll that carried no
new bid at all.

**The tick is on the nomination form too.** A nomination opens with the
nominator's own bid, so everything a bid can declare it can declare as well;
`nominate()` marks the opening bid `mle` on the same test `placeBid()` uses
(declared **and** paid for by the exception). It used to mark it from the money
alone, so an over-the-cap nominator declared nothing and still opened a lot a
rival could level. `NOMUI` remembers that form across the poll exactly as `BIDUI`
does the bid panel, and is cleared once the nomination lands.

**The tick is a declaration about a bid not yet made, so it is on screen whenever
the club has an exception to declare** — `ml>0` and no Bird right of its own on
that player, which would cover him instead. It first shipped gated on the *next
quarter* already exceeding cap room, which meant that in an offseason where every
club has room **nobody could ever tick it**. A tick at a price the cap room covers
is not refused either: `mleNeed()` decides whether the exception is really paying,
and the bid is marked `mle` only when it is — otherwise a rival could level an
ordinary bid.

**The auction poll rebuilds the bid panel every four seconds, which threw away
whatever the GM was in the middle of** — his half-typed bid, his max, and the tick,
so a bid sent a moment later went in undeclared. `BIDUI` remembers the three,
keyed to the lot so a new player starts clean, and `bidControls()` puts them back
after the rebuild. Same answer the strategy board's `stratFocus()` gives.

The one gap: the commissioner's assignment dialog does not debit the pot. It exists
to make the ledger match reality and warns rather than blocks throughout; the
auction is the path that spends the exception.

**Trades**: salary matching is **off** by default and is now the commissioner's
switch, `S.cfg.match`, read through `matchOn()`. A missing key means off, so
nothing migrates. With it off a deal needs only the **hard cap** and the roster
limit — the one rule the rulebook never lets anything beat. Re-validate at accept
time either way — rosters move between offer and acceptance.

Switched on, the old bands apply to a club over the cap before the trade or that
the trade pushes over:
- $9.75 or less → 150% of outgoing
- $10.00–$19.50 → outgoing + $5.00
- $19.75 or more → 125% of outgoing

A club can also trade the **rights** it holds to a player whose deal is expiring
— Bird, Early Bird, or restricted — and the rights travel with him. `tradeRight()`
decides: an expiring player with no rights at all is an unrestricted free agent
nobody can trade, and a player who has cleared waivers is gone.

Those players carry no salary for next season, so they move **$0**. Two things
follow, and both were wrong the first time:

- They are not in `headcount()`, so the roster delta must count contracts only.
  Counting selected players instead let a club at the roster limit send rights
  and take back a contract.
- `$0` is not the same as missing. Checking `y[1]` alone to confirm a club still
  has a player rejected every rights trade at accept time as though the player
  had left.

**The commissioner's player table** (`drawAllPlayers()`, Commissioner tab) lists
every contract in the league — club, salary now, salary next season and the two
after, years left, option, rights, year acquired, rating — *plus every unsigned
free agent in the pool*. Filterable and sortable, with an Edit button per row. It
is the only place expiring players can be edited or moved: the Move tool above it
lists only players with `y[1]` set, so before this there was no way to correct an
expiring player's club or rights without signing him first.

A **contract** row opens `openEdit()`. The commissioner-only block (`#edComm`)
adds club, `y[0]`, position, option and rights; a GM editing his own roster still
sees exactly the four contract fields he always had. Changing the club moves the
player and logs it as a trade rather than an edit.

An **unrostered** row has no contract to open, so `openPlayerEdit()` opens the
*same* dialog empty, with "— not on a roster —" selected in the club list. Give
him a club and a salary for next season and he is assigned; leave the club blank
and only his player record is saved. There is one dialog for every player in the
league — `fillComm()` fills the commissioner half either way.

"Not on a roster" is offered **only** to a player who is already unrostered, so
the dialog can never become a way to release somebody. That is what Cut is for,
and Cut carries the waiver rules this path does not.

**Saving the season phase asks first**, and the question says what will actually
happen — the IR and lineups opening or closing, how a release will be treated,
how many salaries come off the books tonight. It is the most consequential switch
on that page and the only one that changes the rules under every GM at once.

Assignment warns rather than blocks on the two limits it can break — past the
hard cap, and over the roster limit. This dialog exists to make the ledger match
reality, including a reality somebody already got wrong, so it confirms and
proceeds. The hard refusals stay where GMs act: `signPlayer()` and
`validateTrade()`, which still reject both outright.

The player record itself — the position shown for him, and the spelling the
league spreadsheet uses when it disagrees with the box scores — lives in the
settings slice as `S.cfg.pos` and `S.cfg.alias`, written through `saveRecord()`.
Both are mirrored into the module-level `POSFIX` and `ALIAS` maps by
`rebuildPlayerFixes()`, because `canon()` runs inside tight loops and must not
reach into `S.cfg` on every call. Call `rebuildPlayerFixes()` after anything that
replaces `S.cfg` — `applySlice()` and the boot sequence already do.

A position override is only kept for a player with no roster entry; once he is
rostered his own entry carries the position and the override is dropped, so there
is exactly one place to look. The alias is kept either way.

The alias field is the supported fix for the name-matching problem above: it maps
a roster spelling onto a RATER player so his stats stop reading as zero. A
commissioner alias beats the built-in `NAMEFIX`.

Stats are deliberately not editable here. They come from the season's box scores;
a GM's own numbers belong in projections, which never leave his browser.

**Exporting the table is `leagueCSV()`, not `tableToCSV()`.** The generic helper
scrapes rendered HTML, so it carries `$39.25` where a number belongs, an em dash
where a blank does, and none of the fields the table does not draw. `leagueCSV()`
writes the roster entry's own values — one row per contract, plus one per
unsigned free agent. **The salary columns are named for the seasons they hold**
(`salary_2026-27`), not their position, because position stopped meaning anything
when contracts became season-keyed; `csvSeasonCols()` is evaluated per export so
the headings move with the league. Salaries are plain numbers and the raw `o` and `b` text
rather than what `birdKind()` makes of them. `key` is the canon name and is the
column that identifies a player; `player` is the club sheet's spelling, and six
of those differ from the box scores. Two buttons: one honours the filters, one
deliberately clears and restores them, because an export meant as a backup must
not silently inherit a filter somebody left set. `downloadCSV()` prepends a BOM
so Excel reads Jokic and Sengun as UTF-8.

Reading a CSV back in is **not built**, and it is the harder half: identity
(a typo makes a new player rather than editing one), a preview before any write,
a rule that a missing row never means "cut him", and a re-read before applying,
since the `rosters` merge replaces a club wholesale.

Free agents in this table are the *strict* reading — nobody on any roster —
unlike the strategy board. A man in the last year of a deal is already listed
under his club, and listing him twice would give the commissioner two rows for
one player. Duplicate *contract* rows are left visible on purpose: the sheet
really does carry Poeltl on two rosters, and hiding that would hide the problem.

**The league's own name** is `S.cfg.league`, the first field in League settings.
`leagueName()` is what every screen asks — the cleaned value, or `LEAGUEDEF`
("League Ledger") when it is blank, because a league that never set one is still
called something. `render()` writes it into `#brand` and `document.title` on
every draw rather than once at boot: it is a settings-slice value, so a rename
made in one browser arrives in the others on the poll. `leagueNameError()` is the
check the save runs (blank is fine, at most `LEAGUEMAX` characters, needs a
letter or a number) and `normCfg()` collapses the whitespace and caps the length
on the way in. The `<title>` in the file stays "League Ledger" — it is the name
the page carries until the first render.

**Adding a player to the pool** is on the same tab. `RATER` is a hand-transcribed
snapshot, so a man signed since, a call-up, or somebody the sheet missed has no row
and cannot be nominated, drafted or signed. `S.cfg.addl` is the commissioner's list
of extras; `addlPlayers()` returns them in RATER row shape with **`g`, `s` and `tot`
null**, exactly like an undrafted rookie — `hasStats()` is what every table already
asks, so no screen changed and nothing invents numbers for a player nobody has any
for. `addlError()` is the check (blank, over 60 characters, already in `RATER`,
already added, already on a roster). A RATER row always wins, so when the feed
lands the extra simply stops being used. It rides **settings**: league-wide
reference data written rarely by one person.

**Emailing the league** is `wireBroadcast()` and `{kind:'all'}` in `notify.mjs`.
Three things guard the one endpoint that writes free text to more than one person:
**only the commissioner login** may send it (a deputy's club PIN is not enough —
this leaves the app and cannot be taken back), every address still comes from the
rosters slice rather than the request, and the whole run is counted against the
daily ceiling **before** anything is sent, so a broadcast that would breach it
sends to nobody rather than to half the league. The body is plain text, escaped,
with its line breaks kept.

**Adding a club** is on the same tab. A new club joins with an empty roster and
no PIN, so the first person to sign in as it claims it. Nothing else is
league-wide — the cap, the tax and the 920-game limit are all per club.

**The trade block** is one boolean, `p.blk`, on the roster entry — not a separate
list. It therefore rides the `rosters` slice and merges per club exactly like a
cut or a signing, so two GMs listing players at the same moment cannot collide.
A GM lists his own from the roster table on My Team; `toggleBlock()` enforces
that, and refuses a player `tradeable()` rejects — an expiring player with no
rights is an unrestricted free agent nobody can offer.

**Editing a signed contract is the commissioner's job, not a GM's.**
`canEditContract()` is `isComm()`, and `openEdit()` refuses anyone else — so does
the save handler, belt and braces. A GM still runs his own club: he signs free
agents, lists players on the block, uses the IR and releases anybody he likes.
What he cannot do is rewrite terms already on the books. Cut carries the waiver
rules; the edit dialog does not, which is exactly why it is not a GM's to reach
for. The Edit button is hidden for a GM on both My Team and the club page; Cut
stays.

**My roster is not in a `.scroller`.** `.scroller table` sets `min-width:760px`,
and the roster used to sit in a half-width `.twocol` column, so the action
column — cut, block, IR — was always off the right edge. It runs full width now
under `.rosterwrap`, which sizes to the page and wraps its buttons instead of
widening the row. Do not put it back in a `.scroller`.

**A listing does not travel with the player.** Bird rights do; a listing belongs
to the club that made it. Every point where a roster entry crosses clubs calls
`unlist()` — `applyTrade()`, the commissioner's Move tool, the club select on the
edit dialog, and `signPlayer()` when it moves an expiring man. Miss one and a
traded player arrives at his new club still advertised, on behalf of a GM who
never listed him.

The Trades tab opens with the block, filterable by club and name. "Add to trade"
loads the player into the builder: his club goes on the far side and yours on the
near one, so you are always looking at what you would give up.

**Anyone may build any trade; only the clubs in it may propose it.**
`tradeSideOf(v)` returns the signed-in GM's side or null, and both `drawTrade()`
(which disables the button and says why) and the click handler check it — a
disabled button is a signpost, not a rule, and a stale render leaves it
clickable. The machine is for working out what a deal between two rivals would do
as much as one of your own, so building stays open to everybody. The commissioner
has no club, so he answers for whichever club he is acting as on My Team.

**The Stats button in the pick lists opens the shared modal**, like every other
clickable player name. It used to render a card into a panel below the builder,
so reading the stats you had just asked for meant scrolling past both pick lists
and losing your place — the same fault the Free agent classes tab had, and the
same fix. `#tradeDetail` is gone.

**Stats in the trade machine.** Each pick-list row carries a line under the name —
games first, then points, rebounds, assists and threes. Games lead because of the
920-game cap: what a player costs in slots matters as much as what he does in
them.

Below the builder, `drawTradeCats()` shows what each side sends across all nine
categories and the net swing for each club. These are **season totals**, counted
the way `clubTotals()` and `standings()` count, because the league scores totals
rather than rates. Two things are easy to get backwards:

- **Turnovers invert.** A club shedding them is gaining ground, so `catGood()`
  reads a negative delta as good for `TOV` and bad for everything else.
- **Percentages do not net.** FG% and FT% are attempt-weighted and cannot be
  added across clubs, so they are shown per side and the net row leaves them
  blank rather than printing a meaningless number.

A player with no games on file counts as zero and is reported in a footnote, not
silently dropped.

### A club cannot buy back what it paid to release
Two rules sit on a release and they are **not the same rule**:

1. **Above the minimum.** A club that releases a man for more than `S.cfg.minSal`
   cannot sign him back **for the rest of that season and the following
   offseason**. That window is one release cycle, so it is the same test either
   side of the phase switch — a **hard bar in both phases**. Cutting a $13.75
   contract and buying it back at $1.00 is a renegotiation, not a release.
   Without the in-season half a club could cut a $4.00 man in February and
   re-sign him at $1.00 the same afternoon: the dead money makes that cost more
   for the year, but it still clears his books for next season.
2. **A multi-year deal**, the rulebook's own rule below: hard in the first
   offseason after the release, minimum-only during the season that follows.

A **minimum** release bars nothing: a GM parking an injured minimum player must
not be locked out of his own club, and there is no salary to renegotiate.

Neither rule restricts any **other** club. A released player is a free agent to
the other eight and always was, which is exactly what makes the barred list worth
showing — those players are still available, just not to you. `drawBarred()`
therefore renders in **both** phases.

| | |
|---|---|
| `cutRecords(team,name)` | every release of him by that club, matched through `canon()` |
| `cutCurrent(c)` | is this release in the current cycle? |
| `cutAboveMin(c)` | released for more than today's minimum |
| `paidCut(team,name)` | his dearest release in this cycle, or null |
| `cutRestriction(team,name)` | `null`, `{hard,why}` or `{minOnly,maxYears,why}` |
| `unsignableFor(team)` | one row per barred player, dearest first |

`cutRestriction()` carries a **`why`**, and every refusal prints it —
`signPlayer()`, `signBlock()`, `placeBid()`, `nominate()` and `restrictionNote()`
all say the same sentence. Nomination is blocked too: a nomination opens with the
nominator's own bid, so a club that cannot sign him cannot put him up.

**The old rule was inert.** `cutRecord()` required `x.blocked`, and **no seed cut
record carries `blocked`, `live` or `at` at all** — so it matched nothing and the
whole restriction did nothing against the only cut list this league has. It also
compared raw strings, and the cut list spells one man "Wendall Carter Jr" where
the box scores say "Wendell".

**The window is the rest of the season he was cut in, plus the offseason after
it** — then it lapses. Because `curSeason()` during an offseason is already the
season being built, "the offseason after 2025-26" is `season='2026-27'` with the
phase still offseason. So Payton Pritchard, released during 2025-26, is out of
N. Daman's reach at the 2026 auction and **free to them the moment 2026-27 goes
live**. That is the whole reason the league year has to be able to move.

`normRosters()` stamps a release that has none with the season just **played**,
not the one being built, and writes `cv` so a stamp from the version that got
this wrong can be told from a real one and corrected. `releaseRecord()` stamps
`cv` at birth. Multiple releases of the same man resolve to the **dearest**:
cutting again at the minimum must not clear the bar.

The seed bars seven players across three clubs — D. Fink (Brook Lopez $5.75, Kon
Knueppel $4.50, Dereck Lively II $3.25), N. Fink (Myles Turner $13.75, Derik
Queen $3.75, Jalen Green $1.25) and N. Daman (Payton Pritchard $1.25) — all
released during 2025-26, so all seven lapse when 2026-27 opens.

`drawBarred()` is the panel on the auction tab; the club page's release
history tags each barred row; the strategy board tags them too.

**Cuts** depend on season phase, and this is the part that is easy to get wrong:
- **In season**: salary stays on the cap until the season ends, then clears. It
  never carries into the next year.
- **Offseason**: salary comes off immediately and all remaining years are voided.
- On a deal of **two years or more**, the releasing club cannot re-sign him
  during the first offseason after the release. He *may* be signed during the
  following season to a **one-year minimum contract**. A multi-year deal waits
  for the next offseason. Other clubs face no restriction at all.

**Escalation**: $0.75–$3.75 does not escalate. From $4.00 up, 4.5% normally or
7.5% with Bird rights. Raises never compound and always round **up** to the next
$0.25.

**Rookie draft**: one pick per club, in reverse order of finish — the champion
picks last. Three years with a rookie option on the last. First pick is 3.57% of
the cap rounded up to $0.25, each later pick $0.25 less. Rookies sign after the
auction and do not consume auction cap space, but the hard cap still binds: a
club with no room passes. Anyone undrafted is an ordinary free agent.

**This year's drafted rookies count against the hard cap but not the soft cap.**
`committed()` is the hard-cap total and includes them; `capCommitted()` is the
soft-cap total and leaves out `capExempt(p)` — `p.rookie` and `p.acq` equal to
`leagueYear()`, both written by `makePick()`. `capRoom()`, the cap-space figures
on the club page and My Team, and the trade machine's over-the-cap test all read
`capCommitted()`. Next season he counts against both. Before 2026-10-09 every
pick ate the club's auction cap room.

### How the draft is stored
Two pieces of state, in different slices on purpose:

| | | |
|---|---|---|
| `S.cfg.draft` | year, order, salary per slot, open/closed, how many future drafts are tradeable | commissioner input, written once → **settings**, last write wins |
| `S.teams[t].picks[]` | who holds which pick and what he did with it | written by nine GMs during the draft → **rosters**, which merges per club |

That split is why two clubs picking at the same instant cannot collide, exactly
like two GMs listing a player on the block.

**A pick is identified by its draft year plus the club it originally belonged
to, never by slot.** A slot only exists once the order is set, and picks are
traded years before that. A club that still holds its own pick has **no record
at all** — `pickHolder()` falls back to the origin club — so nothing has to be
seeded and an existing league needs no migration. `takePick()` materialises a
record the first time one is needed.

The commissioner enters the order and the salaries under **Rookie draft input**
on the Commissioner tab. `rookieScale()` fills the salary column from the
rulebook formula. Nothing is on the clock until the draft is opened, and the
draft cannot open until every slot has a salary.

`makePick()` writes `y:[null,sal,sal,sal]` with `o:'RO'`. A club that cannot fit
the pick passes; a pass consumes the pick. The commissioner can undo either.

**Protections are read, never applied.** `protTriggered()` is a pure function of
the order: "top N protected" means the pick stays with the club it came from if
it lands in the first N slots, and `effHolder()` is what every screen uses.
Re-saving the order re-reads it and nothing has to be unwound. The one place a
protection *moves* a pick is `closeDraft()`, which rolls an obligation marked
`roll` onto the next draft and stamps `rolled` on the record so it cannot happen
twice.

**Picks trade like any other asset.** They move $0, are not in `headcount()`, and
so touch neither salary matching nor the hard cap — an offer of picks alone is
still a real offer. The sending club sets the protection in the builder; it is
carried on the offer (`givePk`/`getPk`) and written onto the record only when the
trade executes. `recheckTrade()` rejects a pick the club no longer holds or has
already used.

**The rookie class is the 2026 NBA first round** (`ROOKIES`, 30 players, in draft
order, positions folded to G/F/C). Each year, replace the array wholesale with the
new first round — nothing in the draft code reads anything but `n` and `p`.
`ROOKIES_PLACEHOLDER` is `false`; set it back to `true` only if the array ever holds
made-up names again, which turns the warning banners back on.

The draft year that makes picks tradeable is live data (`S.cfg.draft.year`, set on
the Commissioner tab), not code. Tradeable picks are that year plus `future` years
after it, so a draft year one ahead of the real one hides that year's picks.

---

## The 920-game cap

The league caps each club at **920 total player-games per season**. This is the
single most important modelling constraint and it is easy to forget.

It means **per-game rate matters far more than availability**. A player who plays
78 games is not worth much more than one who plays 70 if you are already at the
cap — the marginal games are simply discarded.

`fullTotals()` allocates game slots to a club's highest-rate players first, then
fills any remainder at replacement level so a half-built roster is never compared
against a complete one. Do not remove the replacement fill; without it every
comparison against the current league is meaningless, because most clubs are only
partly signed during the offseason.

Replacement level is the median minimum-salary ($1.00–1.25) player of 2025-26.

**Under a live period `fullTotals()` reads `seasonLine()`, not `pstat()`**
(2026-11-17). `pstat()`'s games in a live window are the games played in it — a
dozen in November — so fifteen players filled 177 slots and every build finished
last. `seasonLine()` keeps the window's per-game rate and takes games from the
2026–27 aggregate, else 2025–26, else a rookie's pace; a man with no games in the
window keeps his season line. The what-if build also **replaces** the GM's own
club in the VS NOW ranking: beside it, a build of his own roster raced an exact
copy of itself and lost every tie.

---

## Player data

`RATER` holds **586 players — the whole of 2025-26, with no games or minutes
cutoff**. It replaced a hand-transcribed 390 that kept only rostered players plus
free agents at 25+ games and 12+ minutes; a cutoff is a filter, and filtering is
the GM's job now that the rater has one. Source is Basketball-Reference's season
totals export, converted on import.

Four things about that import are worth keeping straight:

- **`s` is still per game**, to two decimals. The source publishes totals and the
  whole app — `pstat()`, `AGG`, a GM's projections — reads per game, so the
  division happens once at import rather than everywhere at read. The extra
  decimal is for the totals basis, which multiplies back up by games played.
- **`s.MP` is new**, and is what the dynamic rater's minutes floor reads. Nothing
  else touches it; the accumulators that walk a stat line iterate their own keys,
  not `s`'s, so adding one was inert.
- **A traded player has one row, from the source's combined line.** The export
  carries a `2TM`/`3TM`/`4TM` row *and* a row per club, and 72 players have one.
  Taking a club row would book half a season as the whole of it.
- **Four rostered men missed the entire season** (Haliburton, Irving, VanVleet,
  Lillard) so the box scores have no row for them. They keep their zero-game
  entries rather than vanishing off their clubs' rosters.

Games agree exactly with the old table on all 386 players common to both, which
is what proves the traded-player handling and the parse; the per-game numbers
differ by at most 0.05, which is the old table's one decimal against the new
two. Treat any single surprising number as worth verifying.

`BENCH[cat][position]` is the real distribution of what finished 1st through 9th
in each category, averaged over the five full nine-team seasons (2022–2026). The
2021 COVID season is **excluded** — at 731 mean games played its totals sit far
below every other year and blending it in drags the benchmarks down.

Ratings are 9-category z-scores against the whole rated pool, with FG% and
FT% weighted by attempts so a high volume of bad free throws hurts proportionally.
`raterScore()` is the one implementation — see below.

### Name matching — this has bitten us
Roster names come from the league spreadsheet, stat names from box scores. Six
differ: Jokić/Jokic, Şengün/Sengun, Vučević/Vucevic, Poetl/Poeltl, Wendell Carter
(Jr.), IR-Kevin Porter Jr. Before `canon()` existed, those players silently
contributed **zero** to every projection — Osborn was missing 1,801 points because
the best player in the league was invisible.

**Always route player lookups through `canon()`.** It handles the alias map plus
an accent-stripping fallback.

**`NAMEFIX` has a direction, and one entry was stored backwards.** Its key is the
spelling the *roster* uses and its value is the spelling `RATER` uses, so every
value must be a real `RATER` row and no key may be — `canon()` returns the value.
`V. J. Edgecombe` was in it the wrong way round: the RATER row carried the key's
spelling and the value, `VJ Edgecombe`, matched no row at all. So `canon()` sent
Brice's first-round pick to a name nothing had and he contributed **zero** to
every projection — the Jokic fault again, on a player nobody had noticed. The row,
the `AGG` key and the `NBATM` key now all use `VJ Edgecombe` (both of those are
read through `canon()`, so both must be keyed on RATER's spelling); the SEED
roster keeps the sheet's `V. J. Edgecombe`, which is exactly what NAMEFIX is for.
`tests/test.js` now asserts the invariant for every entry, and separately that
every rostered player resolves to a row.

`rightsOf()` compared raw strings and so was part of this: asked about "Jakob
Poeltl" (the box-score spelling) it never found "Jakob Poetl" on N. Fink's
roster, and told the club it held no Bird rights on its own expiring player.
It matches through `canon()` now.

The seed data carries Poeltl twice — expiring on N. Fink as "Jakob Poetl" and
signed on Christman as "Jakob Poeltl". `canon()` folds them into one player and
the signed deal wins. The commissioner's player table is where that gets fixed.

---

## Testing

**Do not ship on `node --check`.** Several of the worst bugs in this project were
syntactically perfect and completely broken:

- `const redraw={}` declared after code that assigned to it — a temporal dead
  zone error that killed the entire script on load. The page rendered styled and
  completely inert.
- `.moremenu{display:flex}` overriding the browser's `[hidden]{display:none}`,
  because author CSS beats the UA stylesheet. The menu was permanently open.
- `nav{overflow-x:auto}` clipping the absolutely-positioned dropdown, so it opened
  correctly every time and was never visible.
- `S.teams[t].pin` throwing inside a form-submit handler, so sign-in died silently
  and the dialog closed. Users reported "nothing happens."
- Deferring focus into the sign-in dialog by 50ms. `showModal()` focuses the club
  select, so anything typed in that window went into the dropdown — changing the
  club by type-ahead — and a field-blanking step on the same timer wiped the PIN.
  Typing "1234" the instant the box opened left "4". Nothing about opening that
  dialog may be deferred; the PIN carries `autofocus` and is focused synchronously.

The reliable method is a Node DOM stub that actually executes the script and
exercises the functions. It lives in `tests/`:

```
node tests/test.js        the app: 1251 assertions against the real functions
node tests/smoke.js       renders every view in BOTH season phases, as signed-out,
                          commissioner and each GM — the live season is what opens
                          the lineup block, the IR and the lock
node tests/mail.test.js   the mail functions' pure logic, no Netlify runtime
```

If you are checking that code *parses* rather than *runs*, you are testing the
wrong thing.

The server-side suites (`tests/*.test.js`) run the same way. `tweets.test.js`
imports the Anthropic SDK, so run `npm install` in `deploy/` first (the lock file
it writes is not committed). `clubs.test.js`'s in-memory store decodes keys the
way Netlify does, which is what makes the `?`/`#`/`%` key tests mean anything.
All fourteen passed on 2026-11-17, the first full run since October: the main
suite had been stopping at the lineup tests because the DOM stub had no
`style.setProperty`.

Point it at an older build to prove a test is not vacuous:
`node tests/test.js /tmp/old.html`.

Watch for false negatives in the harness itself. Three have bitten already, all
in `tests/dom.js`:

- the app registers multiple document click listeners, and a stub that keeps only
  the last one reports working features as broken;
- `querySelectorAll` returning fresh objects on every call silently discards the
  handlers the app just bound to them, so every button looks dead;
- a plain `value` property does not coerce to a string the way a real input does,
  so `.value.trim()` throws on a number the app itself assigned;
- replacing a `<select>`'s options resets its value in a browser, and a stub that
  keeps the old string reports a correctly defaulted dropdown as holding a stale
  club;
- an attribute parser that only understands `k="v"` never sees `<option selected>`
  or a bare `hidden`, which are exactly the two things this app leans on most;
- **an element reused by id keeps state the new markup does not declare.** The
  reuse is deliberate — the app binds handlers straight after writing `innerHTML`,
  and handing back a fresh object made every button look dead — but a browser
  *destroys* the old node, so `checked`, `disabled` and a `value` attribute have to
  be re-derived on each scan. Without that a checkbox re-rendered unticked stayed
  ticked, and the stub reported a working reset as broken. It is the `<select>`
  value fault in the other direction.

**`querySelectorAll` only understands attribute selectors.** `#tabs button` finds
nothing, so anything reached that way — `goTab()`, `markPhaseTabs()` — cannot be
asserted in Node. Test the rule there and verify the DOM in a browser.

**Chromium is available in this sandbox** at
`/opt/pw-browsers/chromium-1194/chrome-linux/chrome`, with `playwright-core`
installable. Load `deploy/index.html` over `file://`, drive it through the
globals — `applySlice('settings',{...fresh().cfg,phase:'season'})`, `render()`,
`goTab()` are all function declarations and therefore on `window` — and measure
or screenshot. Three lineup layouts were rejected that way before one shipped,
and the tab hiding above was confirmed there rather than guessed. `S` and `me`
are top-level `let`s and are **not** reachable; go through `applySlice()` and
`localStorage.ll_me`.

Note that top-level `let`/`const` do not land on a vm's global object. `run.js`
appends an epilogue exposing them as `ctx.__X`; add a name there if a test needs
one.

---

## Email

GMs can put an address on their club (`S.teams[t].email`) and opt into a daily
digest (`S.teams[t].daily`). Both live in the **rosters** slice, which means they
carry exactly the same exposure as the PINs: anyone who can reach `/api/state`
can read them. The Commissioner tab says so in a banner and the dialog repeats
it. Do not present these addresses as private.

Sending is Resend over plain `fetch` — no SDK, so `package.json` keeps its single
dependency. Everything is environment variables, set in Netlify under Site
configuration → Environment variables:

| Variable | | |
|---|---|---|
| `RESEND_API_KEY` | required | nothing is sent without it |
| `MAIL_FROM` | required | `HIWW <ledger@hopefullyitwill.work>` — the name before `<` is the sender name GMs see (the emails are branded HIWW); the domain must be verified with Resend |
| `SITE_URL` | optional | links back into the app |
| `LEAGUE_TZ` | optional | defaults to `America/New_York` |
| `MAIL_DAILY_CAP` | optional | defaults to **100** sends a day — Resend's own free-tier daily limit, so our ceiling bites first |

**With no key set, every send returns `{ok:false, reason:"not configured"}` and
the caller carries on.** That is the deliberate default: a fresh deploy never
mails anyone. Keep it that way — no code path may assume mail is available.

`/api/notify` (`notify.mjs`) sends a trade-offer nudge and a test message. **It
never accepts an address.** It takes a club *name*, looks the address up in the
rosters slice, and sends there — so it cannot be turned into an open relay. It
checks the club's PIN, which is the same honour-system bar as the rest of the app
and stops accidents, not a league-mate who reads the source. The real protection
is the daily ceiling in `lib/league.mjs`, which is a cost control, not a security
control.

Mail is always a nudge, never the mechanism. A trade offer is saved and visible
on the other GM's Trades tab before `notify()` is called, and every failure is
soft — the toast says whether the mail went out. Do not make a move depend on a
send succeeding.

`daily.mjs` is a **scheduled** function (`export const config = {schedule}`), not
an endpoint. It mails every club that has an address and the digest switched on,
listing the league's transactions from the previous day, and writes the `digest`
key so a re-invocation cannot send twice. Scheduled functions only run on a
git-connected deploy — a drag-and-drop upload schedules nothing.

"Yesterday" means yesterday in `LEAGUE_TZ`, not UTC. A move made at 9pm Eastern
is stamped after midnight UTC and would otherwise be filed under the wrong day
and mailed a digest late. `dayIn()` in `lib/format.mjs` handles this and is the
single most test-worthy thing in the mail code.

**The digest carries no stats**, and that is not an oversight — the nightly stats
feed below is not built, so there is no `daily/<date>` key to read. The email
leaves a marked slot saying so. When the feed lands, the stats half drops into
`digestBody()` without redesigning the email.

`lib/format.mjs` imports nothing at all, so all of this is testable with no
Netlify runtime and no `@netlify/blobs` installed. Put new pure logic there
rather than in `league.mjs`.

## Chat and notes

Two things share the Chat & notes tab, and the split is the point.

**League chat** is public to anyone who can reach the app. It rides its own blob
key, `chat`, deliberately outside the five slices: it is written constantly and
read by nobody who cares about contracts, so putting it in `rosters` or
`settings` would race every roster write and grow the payload the auction polls
every four seconds. Its own key costs nothing and cannot collide.

Posting goes through the **same append endpoint the transaction log uses** —
`POST /api/state?key=chat&append=1` prepends server-side with no revision check,
so two GMs posting at the same instant both survive. The server keeps the last
5000 entries; at a few hundred bytes each that is about a megabyte at the very
worst, and the client draws only the newest `CHATSHOW`. Posts cap at
`CHATMAX` characters.

Deleting is the one operation that needs a revision, because it rewrites the list
rather than adding to it: a 409 re-reads and retries once. A GM may delete his
own posts, the commissioner anybody's.

Chat is **not** in `?key=all` and is not polled unless the tab is open — opening
it is what fetches it. Do not fold it into the slice poll.

Every post is escaped through `htmlEsc()` on the way to the screen. It is the one
place in the app where a league-mate types text that everyone else renders.

**My notes was taken off the Chat tab (2026-10-14, league request).** The
encrypted `notes` box, `loadNotes()`/`saveNotes()` and the stored copies are all
still there and still load at boot; only the textarea is gone, so putting it back
somewhere is markup and nothing else.

**Replies.** A post can answer another: `m.re = {id, by, t}` — the original's
`chatId()`, author and first 90 characters — so the reply reads on its own even
if the original scrolls away or is deleted. `CHATRE` is the post being answered,
shared by both composers; the reply bar (`chatReBar()`) shows it with a ×. The
quoted line jumps to the original on the Chat tab.

**Home carries the room too**: a one-line summary (`chatSummary()` — new since
you last opened Chat, posts today and from whom), the newest `CHATHOME` posts with
Reply/Delete, and its own composer (`drawHomeChat()`). Reading it on Home does
**not** mark anything seen. Because Home shows it, chat now loads at boot and the
once-a-minute peek re-fetches the room when its revision moved — still never on
the four-second slice poll.

## Auth

### Commissioner access is not the commissioner login
Two people run this league and one of them also has a club, so the tools cannot
hang off the commissioner login alone. A club named in **`S.cfg.deputies`** signs
in as itself — its own roster, its own encrypted notes, its own turn on the
auction's nomination snake — and *additionally* carries the Commissioner tab and
every power on it. `DEPUTY_SEED` is `A. Daman` and `N. Daman`.

The app asks two different questions and they are not the same question:

| | |
|---|---|
| `isComm()` | am I the commissioner login, with no club of my own? |
| `hasComm()` | may I use the commissioner's tools? |

Everything meaning **"acting as a GM"** must keep asking `isComm()`: the club
switcher on My Team, nominating, `cboxRemoteKey()`, who a log line is attributed
to. Everything meaning **"may I do this"** asks `hasComm()`. Do not widen
`isComm()` itself — that would give a deputy the commissioner's clubless identity
and strand him from his own team.

`canGrantComm()` is `isComm()`: only the commissioner login hands access out or
takes it back, so a deputy can neither promote himself nor demote the man who
appointed him. `toggleDeputy()` writes the **settings** slice and logs it.

`normCfg()` seeds the list **only when the key is missing**, never when it is
present and empty — otherwise revoking the last deputy would silently re-grant
him on the next load. It runs in `applySlice('settings')` and at boot.

### Who runs a club, as opposed to what it is called
A club name is a label, and labels change — clubs get renamed, sold and handed
on. **`S.teams[t].gm = {first,last,at}`** is the person behind it, written once
and then fixed. That is the whole point: a name its holder can edit is not an
identity.

It rides the **rosters** slice, so it merges per club like a cut or a signing,
and `renameClub()` carries it across for free — the rename moves the whole club
object, which is exactly the case this record exists for.

| | |
|---|---|
| `gmOf(team)` | the record, or null |
| `gmName(team)` | `'Nathan Daman'`, or `''` |
| `clubWho(team)` | `'Osborn (Nathan Daman)'`, or just the club |
| `gmNameError(f,l)` | why this pair cannot be recorded, or null |
| `saveGmName(team,f,l)` | the one writer; confirms, because it is permanent |

**Fixed means fixed *to the GM*.** `saveGmName()` refuses a second write unless
`hasComm()`, so the commissioner can still correct a typo — an identity nobody
can repair is worse than one its owner cannot casually rewrite, and he is
already the reset path for a forgotten PIN. A correction keeps the original
`at`; only the names change, and both writes are logged.

Once it is on file the Settings form is **replaced by the record** rather than
left editable-looking and then refused on save. The club page carries a
`.gmpill` and the commissioner's GM access list shows it under the club name,
which is where you go to ask who a club actually is.

`nameClean()` collapses whitespace and trims; beyond "both names present, under
40 characters, contains a letter" the app does not second-guess what somebody is
called.

### A GM's own settings
`v-settings` is his club's name, the address the league mails, and his PIN —
three things he used to have to ask the commissioner for. The tab is hidden for
the commissioner login, which has no club; a deputy sees it for his own club, as
`isComm()` is false for him.

Changing his own PIN needs the **current** one; the commissioner's GM access list
stays the reset path for a GM who has forgotten it. A PIN change re-keys the
encrypted `cbox*` stores by reloading them — the server copies can no longer be
opened, `cboxPick()` therefore keeps the local mirror, and `cboxLoad()` re-uploads
it under the new key. Recovery, not loss.

**A rename is a migration, because the club's name IS its key.** `renameClub()`
moves, in one write: the `S.teams` key, `picks[].from` on *every* club (a pick is
identified by its origin club), `trades[].a`/`.b` and the picks inside them, the
live auction (`by`, `leader`, `winner`, every bid, the proxy `max` keys, a
pending `match`), `cfg.nomOrder`, `cfg.deputies` and `cfg.draft.order`.
`moveClubLocals()` carries this browser's `<kind>_<club>` mirrors across.

**The transaction log is deliberately left alone**, and so is `HIST`. The log is
the append-only record of what happened under the name the club had at the time;
rewriting it to match a new name would make the ledger lie about its own history.

**A rename REMOVES a key, and the rosters merge could not express a removal.**
It started from the server's copy and only ever added or overwrote, so the old
name came straight back and the league showed the club under *both* names on
every screen that lists clubs — reported from a phone, on Contracts.
`cfg.renames` is the fact the merge was missing: `renameClub()` and
`removeClub()` both call `noteRename()`, and the merge drops a club only when
`renamedAway()` says it went **and** my own copy agrees it is gone, so a name
legitimately used again is never swept up. `renamedAway()` walks the journal in
order, so a club renamed away and later renamed back reads as present.

**The merge was only half of it. Boot put the club straight back.** `seedTopUp()`
tops up any `SEED` club the stored league is missing — a league never written, or
one saved before a club joined the seed, needs that — and losing a key is exactly
what a rename does. So the old name returned on the very next page load, carrying
the full seed roster and an empty PIN, and the league showed the club under both
names again. Worse, once the ghost is in `S.teams` the merge *keeps* it: `mine[t]`
exists, so the removal pass steps around it — that is the guard protecting a name
legitimately used again — and this browser's next write pushes the ghost to the
league database for everybody. `seedTopUp()` therefore asks `renamedAway()` too,
which covers `removeClub()` as well, since it writes `noteRename(t,null)`.
A club that is genuinely missing is still topped up; only a deliberate removal is
protected.

**The base copy has to be anchored on the MIGRATED shape.** `Store.get()` can only
anchor on the raw slices — `normRosters()` reads `curSeason()` and so needs an `S`
that does not exist until boot assigns it — and `normCfg()`/`normRosters()` then
migrate **in place**. That left `BASE` holding the pre-migration shape while `S`
held the migrated one, and `mergeSlice()` tells "I changed this club" from "I am
out of date about it" by comparing serialised copies: every club carrying a legacy
four-slot contract read as *mine*. It stole a league-mate's signing on the next
409 — the exact bug the third copy was added to prevent — and it re-added a club
that had been renamed away. `anchorBase()` re-anchors after the migrations, and
only when there is a read to re-anchor on: with no base at all the first write
wins outright, and overwriting that with a seeded roster would quietly give the
league away.

**Removing a club** is `removeClub()` on the Commissioner tab, and it exists
because the app could add a club and never remove one — survivable until a
rename could leave two. It sweeps exactly what `renameClub()` moves: picks whose
origin was that club (on every club, not just its own), offers it is part of, a
live auction lot it is in, and its place in `nomOrder`, `deputies` and the draft
order. `clubRemovalCost()` is pure and is what the confirmation counts. The last
club cannot be removed, and the log is left alone.

`clubNameError()` is the check: blank, over 40 characters, `__comm__`, unchanged,
or a name another club already has (case-insensitively).

**Anything holding a club NAME must be re-checked against `S.teams`, never
trusted** — a rename arrives in every other browser on the poll. `render()`
re-resolves `activeTeam`, signs out a `me` whose club is gone (as the boot
sequence has always done), and rebuilds the trade machine's `#tA`/`#tB` and the
commissioner's `#meAs` whenever the club list changes. Those selects were keyed
on option *count*, which a rename does not change, and `drawTradeLists()` reads
`S.teams[select.value].r` straight off one.

Honor-system PINs, stored in the `rosters` slice. Anyone who views source can read
them. This prevents accidents and gives an audit trail; it does not stop a
determined league-mate. Netlify's password protection is a paid feature.

Commissioner PIN defaults to `0000` and there is a warning banner until it is
changed.

Sign-in persists in `localStorage` (`ll_me`). It used to be `sessionStorage`,
which the host wipes on remount — that made saved projections look lost, because
the key fell back to `proj_anon`.

---

## Conventions

- Every table gets an `id` and `data-k` headers, wired via `sortable()`. Nulls
  sort last regardless of direction. **A `data-k` header with no `sortable()`
  call is worse than a plain one** — CSS gives it the pointer cursor, so it
  looks live and does nothing. The rookie pool shipped that way; `sortable()`
  also needs a `redraw[key]` or the click changes `SORTS` and redraws nothing.
- **A sort comparator must never index `.s` directly — use `sortStat(row,c)`.**
  A rookie has no box score, so `s` is null, and an unguarded `p.s[c]` inside a
  comparator does not quietly return undefined: it **throws**. `Array.sort()`
  aborts, the draw function never reaches its `innerHTML`, and the table is left
  holding the order it already had. That is what "the free agent list will not
  sort" was — every column that touched `.s` was dead, while rating, games, max
  bid and the two percentages, the four that never read it unguarded, worked
  fine and made it look like a sorting quirk rather than an exception. All seven
  of the app's stat accessors go through `sortStat()` now.
- Player names in tables carry `class="pname" data-player="<name>"`. A delegated
  handler opens the shared card, so projections can be edited from anywhere a
  player appears. A whole row may carry `data-player` instead, which is what the
  Free agent classes tab does — its rows used to render a card into a panel
  pinned under the entire grid, so reading the stats you had just asked for meant
  scrolling past four sorted tables. Prefer the modal.
- Three themes via `[data-theme]` on the root — `dark`, `light` and `jam` (see
  "The Jam theme" below). Every colour is a token. There is a
  global `[hidden]{display:none!important}` because author CSS otherwise wins.
- Sentence case for headings and buttons, not tracked-out caps. Monospace for
  numbers — this is a ledger and tabular figures aid scanning.
- The tabs and groups are in "Where everything lives" above. There is no Menu
  dropdown any more: every page is a button in `#tabs`. `closeMore()`,
  `placeMore()` and `markMore()` survive as no-ops.

---

## A shooting rate is never shown without its volume

FG% and FT% are scored **weighted by attempts**, so a percentage on its own is
half the fact: .900 on two free throws a night and .900 on nine are worth very
different amounts, and only the second wins the category. Every screen that
shows one of these rates therefore shows the makes and attempts it came from.

`RATER` always carried all four numbers (`s.FG`/`s.FGA`, `s.FT`/`s.FTA`) — it
was only the tables that dropped them. Seven of the ten stat tables did not
show FG% or FT% at all, and none of them showed volume anywhere.

| | |
|---|---|
| `shotPct(m,a)` | the rate, or **null** — never a divide by zero |
| `pctText(v)` | `56.9%`, or an em dash — **not** `.569` |
| `madeAtt(m,a)` | `9.9‑17.4`, joined by a **non-breaking** hyphen |
| `shotCell(m,a,edited)` | one cell: the rate, and under it what it is made of |
| `shotCells(s)` / `shotHeads(H)` | the pair of cells, and the pair of headers |
| `shotCellsVs(cur,base,mark)` | the same, with the projections table's amber mark |

**It goes inside the cell, not into new columns.** The rate is the headline and
the volume qualifies it, which is the order the league actually scores in — and
four new columns across seven tables would have undone the mobile work in the
section below. The lineup rows get the same treatment for the same reason:
that grid is tuned to a 1040px cap and two more tracks is exactly what the cap
exists to prevent.

The hyphen in `madeAtt()` is `\u2011`, not `-`. A stat track is four characters
wide and "9.9-17.4" must not wrap onto two lines inside it.

**A rookie has no box score at all** — `s` is null, which is what `hasStats()`
is for — so every one of these is null-safe rather than throwing on `s.FGA`, and
`shotCells(null)` still renders two cells so the row keeps its column count.

**Percentages read as `56.9%`, never `.569`.** `catCell()` in the trade machine
always did; everything else used `toFixed(3)`, which is a box-score convention
that means nothing to half the league. `pctText()` is the one formatter, and the
club profile, the player card, the what-if build and the impact panel all go
through it. A *change* in a rate is percentage points and says so: `+0.42pt`.

**Every column in the player rater carries the number its z-score came from.**
A z-score says how far ahead of the field a player is; it does not say he scored
27.7, and that is the number GMs argue about. `raterRaw(p,c)` is the line under
each cell (`td.zshot`).

Its two shooting columns are where this started: the header said **FG%** and the
value under it was `p.z.FG`, a z-score — the rate itself was never on that screen
at all. They now carry the rate and the makes and attempts.

`RAWKEY` exists because `RCATS` names a category the way the league says it and
`s` keys it the way the box score does: **REB is `TRB` and TO is `TOV`**.

## The rater computes its own ratings now

`z`, `tot` and `rk` on a `RATER` row were computed once, offline, on per-game
numbers against the whole pool. Two controls on that tab need them computed
again, so `raterScore(pool,opts)` is the arithmetic, in the app:

| | |
|---|---|
| `raterScore(pool,opts)` | **pure**; scores, ranks and **copies**. `opts` is `{basis,cats,minG,minMp}` |
| `raterVal(p,c,basis)` / `raterPair(p,c,basis)` | the number, or the made/attempted pair, a category is scored from |
| `raterMin(p)` / `raterHasMin()` | per-game minutes, when the data carries them |
| `RMING` | 15 games — under it a player is listed but not rated. With no cutoff in the data this is the only games floor, and the dynamic rater raises it |

It reproduces the shipped table to within 0.04 of a z-score, which is the
rounding in `s` (stored to one decimal) and not a difference in method: a
counting category is `(x - mean) / sd` across the rated pool, turnovers are that
negated, and a rate is `(his rate - the pool's rate) * his attempts` then
z-scored like anything else. `tests/test.js` asserts the drift stays small — if
that assertion ever fails the **formula** has changed, not the data.

**Nothing in the engine mutates a `RATER` row, and that is load-bearing.**
`p.tot` and `p.rk` are read by the strategy board, the Players tab, the player
card and the what-if lab. An engine that wrote its answer back would silently
re-rank all four, which is exactly what the dynamic rater must never do. Every
caller gets fresh objects; there is a test that serialises `RATER` before and
after and compares.

### Per game or season totals
`RBASIS` picks what every z-score is computed from. `s` is per game throughout,
so a total is that times games played (`rScale()`), and for a rate both the makes
and the attempts scale — which leaves the percentage alone and multiplies its
weight. That is the point: **on totals, durability is volume.** Shai
Gilgeous-Alexander passes Jokic on 68 games to 65, which is the 920-game cap
showing up in the ranking rather than in a footnote.

`raterRaw(p,c,basis)` renders the line under each z-score at the same basis, and
deliberately does **not** call `toLocaleString()` — that follows the browser's
locale, so a season total would read `2,115` here and `2.115` in Berlin, and
`tableToCSV()` would carry the second straight out as a decimal.

### The dynamic rater
`RDYN` is one GM's scratch version: a games floor, a minutes floor and which of
the nine categories count. **The pool it is handed IS the field it z-scores
against**, so raising the games floor re-scores the survivors rather than merely
hiding the rest — that is what makes it an *adjusted* rater and not a filtered
one.

**The display filters must never re-baseline.** Search, club and position filter
what is shown and nothing else: filter to one club and a z-score against fifteen
team-mates would say a club's fourth-best guard is average, which is true of
nothing. Only the dynamic rater's own filters define the field, and that
difference is the whole reason it is a separate mode rather than three more
boxes in the filter row.

`RBASIS` and `RDYN` are module-level and deliberately **not** in `S.cfg`: they
are one GM's way of reading a table, not a league setting, so they are never
committed, merged, polled or carried to another browser. Off, the dynamic
filters are not merely ignored — they are not in the options object at all.

**It is marked as different in four places at once**, because a screen that
silently re-ranks the league looks exactly like a screen that is broken: its own
colour token (`--dyn`, deliberately none of amber/tax/space, which already mean
edited/over-a-limit/room), a badge on the panel, a banner naming the field it is
scored against, and a rank column headed `DYN#` rather than `#`.

**The panel is built once and then only synced.** `drawRater()` runs on every
render and a category checkbox calls it from its own change handler — rewriting
`#rDynBox`'s `innerHTML` from in there removes the node that fired the event and
Chromium throws `NotFoundError` mid-draw, leaving the table half written. Same
fault the bid panel had, same answer: `syncDynBox()` touches only what changed,
and never overwrites a field the GM is typing in. The banner is a separate
element and never an ancestor of a control, so that one is rewritten freely.

The last category cannot be switched off — a rating that is the sum of nothing
is zero for everybody, and a table of identical zeroes is not a punt build.

A minutes floor with no `MP` in the data rates **nobody** rather than silently
matching everybody, and the field is disabled with "no minutes on file" so a GM
cannot get there by accident. That guard is now only a fallback — the 2025-26
import carries minutes — but it is what makes the field safe against a future
source that does not.

### The rater reads whatever the header toggle is showing
`raterPool()` maps `RATER` through `pstat()`, so the table ranks the field on
2025-26 actuals, the 2026-27 aggregate or a GM's own projections, and every
z-score is recomputed against that source's numbers. The aggregate carries its
own games — Jokic at 72 rather than 65 — so the totals basis moves with it too.

**Minutes are carried across by hand, and have to be.** `pstat()` merges a
projection over the actual line through `SKEYS`, which has no `MP`: a projection
says what a player will produce, not how long he will be on the floor. Without
the carry-across the dynamic rater's minutes floor would match nobody the moment
a GM switched to the aggregate. They are last season's minutes under every
source, so the hint under the field says `2025–26 minutes` rather than implying
the projection has an opinion about them.

Under **my projections** the raw line under each z-score carries the amber
`edited` mark, like every other table. On the **aggregate** nothing is marked:
the numbers move but none of them are his.

**`ratings()` no longer carries its own copy of the arithmetic.** It did, and the
two did not agree — it took the pool's shooting rate weighted by games where
`raterScore()` takes it straight, so the same player under the aggregate could be
0.18 apart on the rater and on the Players tab. That was survivable only while
the rater ignored the toggle and the two were never answering the same question.
Now that it does, they have to be the same number, so `ratings()` delegates and
`raterScore()` is the only implementation in the app. `RTGCACHE` still caches it;
`setProjMode()` and the projection load and save already clear that, and they are
the only things that move the pool.


`clubTotals()` and `tradeCats()` keep the sums the rate was computed from, as
`raw`. `standings()` ranks by `PCATS` keys only, so the extra key is invisible
to it; `fullTotals()` already returned them as `agg`. That is what lets the
what-if build, the impact panel and the trade swing table show a club's volume.
In the impact panel it goes in the per-game column, which meant nothing for a
rate and carried an em dash — **per game, like every other row in that column**.
It went in as the club's season totals, so the two rate rows read
"4693.0‑9600.0" under a header saying PER GM while the row under them said 1.24.
Everywhere else the makes and attempts sit beside a total (the what-if build's
YOU column, the trade swing table, the club roster's Season totals row) and are
correctly season totals there; the club roster's own "Per game at 920" row
always divided. Match the column, not the habit.

**Two tables cannot show volume, and it is not an oversight.** `PROF` and `HIST`
are static historical tables holding percentages only — the makes and attempts
behind them were never transcribed. They show the rates and nothing more.

## What counts as a transaction

The history page shows **roster moves only**: `sign`, `cut` and `trade` —
somebody joined a club, left one, or moved between two. `isRosterMove(e)` is the
predicate and `rosterMoves(log)` the filter, both pure.

`edit` is the other thirty-odd log kinds put together — a cap change, a PIN
reset, a deputy granted, a season rolled, a corrected year-acquired. They are
worth logging and they are not roster moves; mixed into one list they buried the
handful of entries anyone opened the page to read. They are still in the log,
still exported, still undoable from wherever they were made, and the count line
says how many are not being shown.

The undo buttons carry the entry's index in the **whole** log, not its position
in the filtered list — `entry(e, L.indexOf(e))`. Get that wrong and the
commissioner reverses the wrong move.

**Export** is `logCSV()` and writes **every** entry, not just the moves: it is a
backup, and the filtering above is a reading aid rather than a claim about what
happened. Detail text is free text a GM typed, so commas and quotes are escaped.

**Delete every transaction** is `wipeLog()`, commissioner-only, and it is the one
operation that rewrites the log rather than adding to it — so unlike
`appendLog()` it needs a revision, exactly like deleting a chat post. A 409 means
somebody logged a move while the confirmation was on screen; the refusal carries
the server's copy, so it takes that revision and tries once more rather than
clobbering them. It confirms twice and points at the export first, because
rosters are stored rather than derived: clearing the log loses the record of
*why* a roster looks the way it does and nothing else.

## Tables on a phone

Three rules, and all three replaced something that looked like a design choice
and was actually data loss.

**A column is never deleted to make a table fit.** `.hide` and `.hide2` used to
be `display:none` below 900px and 820px. That does not narrow a table, it removes
data from it: Contracts showed **two of its seven columns** on a 390px phone, the
free agent classes seven of twelve, the commissioner's player table eight of
thirteen. A column you cannot scroll to is a column you do not have. The classes
are still on about eighty cells — they mark what would go first if it were ever
wanted again — but nothing hides them.

**Wide tables scroll sideways with the name pinned.** `.scroller`, `.rosterwrap`
and `.tscroll` all sticky the first column so a row never becomes an anonymous
line of figures. Two tables lead with a *rank* rather than a name, and a pinned
"231" tells you nothing while the name scrolls away — they carry `data-pin2` and
pin the second column instead, so the rank slides underneath it.

**The action column is pinned to the other edge.** `td.acts` — cut, block, IR, and
Sign on My Team's free agent list — is `position:sticky; right:0`. This is the
fault the app has shipped three times (My Roster's Cut, the Builder's Drop, My
Team's Sign): a button that renders, binds its handler and sits 250px past the
right edge. Letting the stats scroll is what made it safe to stop deleting
columns; pinning the buttons is what keeps it safe. The matching `<th>` carries
`class="acts"` so the header pins with it.

**A long table gets its own scroll box.** `capScrollers()` puts `.capped` on any
`[data-cap]` container whose table is longer than `CAPROWS`, capping it at 70vh
(62vh on a phone). It has to be JS because CSS cannot count rows, and it re-runs
on every render because a filter is exactly what makes a long table short. This
is also what finally makes the sticky header work: a sticky row needs a scrolling
ancestor, and with no cap the page was the only thing scrolling, so the header
slid away and left 390 rows of unlabelled numbers.

**The lineup keeps all nine categories too.** Those rows are a CSS grid, not a
table, and they had the same fault in a different form: `display:none` on the
last **four** stats below 1000px and the last **seven** below 640px, so a phone
in season showed two of the nine — and the pair it dropped last was FG% and FT%,
the two the league weights by attempts. The row scrolls sideways now, with the
slot chip and the player's controls pinned. The second pin sits at **47px**, not
40: the grid's own 7px gap is not part of the first column, and pinning at 40
jams the name against the chip and reads as one run-together word in the header.

**The More menu is placed from the masthead, in JS.** It was `position:fixed`
with `top:auto` below 820px, which asks the browser for the *static position* —
where the box would have sat in the flow — and that spot is inside a sticky
header. Desktop Chrome held it under the bar; on a phone, scrolled down, it went
somewhere you could not see. `placeMore()` reads `#mast`'s bottom edge on open,
on scroll and on resize, so the menu opens directly under the bar wherever the
page is scrolled to, and caps its own height to what is left of the screen.
The masthead carries `id="mast"` because `querySelector('.mast')` is a class
selector and the Node stub only resolves attribute selectors.

**Scrolling, not pagination**, and deliberately. These tables are already sorted
and filtered, so a page number is a third navigation axis on top of two that
already narrow better; browser find works down a scrolled list and not across
pages; and a flick beats tapping a small page control. The `.scroller` div
survives a redraw — only the table inside is replaced — so `scrollTop` and
`scrollLeft` are kept across the four-second auction poll and a GM reading row
200 is not thrown back to the top every time somebody bids.

## The player search box

Six fields let a GM pick a player out of the league by typing. They were
`<input list=...>` against a `<datalist>` of **326-390 options**, which works on a
desktop and is not a control at all on a phone: iOS Safari draws a datalist as a
cramped strip over the keyboard, gives up on lists this long, and other mobile
browsers ignore the element entirely. The only way to pick a player was to type
his name exactly right, from memory.

The `<datalist>` elements **stay**, still filled by the same six lines of drawing
code that always filled them, and are read as nothing but the list of options.
The inputs carry **`data-list` rather than `list`** — that one attribute is the
whole switch, because it stops the browser binding its own dropdown — and
`comboAttach()` renders a real tappable list instead. Nothing that populates a
search box had to change, and everything downstream still just reads
`input.value`.

| | |
|---|---|
| `comboNorm(s)` | accent-stripped, lower-cased, punctuation dropped — so "jokic" finds Jokić |
| `comboFilter(all,q)` | **pure**, and the whole matching rule: starts-with leads, contains follows |
| `comboAttach(inp)` | idempotent; wires one field |
| `capScrollers()` | the table rule above |

Three things about it are load-bearing:

- **The panel is `position:fixed` on `<body>`.** Every other placement can be
  clipped by an ancestor's overflow, which has already cost this app a dropdown
  once — `nav{overflow-x:auto}` hid the More menu, which opened correctly every
  time and was never visible.
- **Attachment is delegated from `focusin`, not done once at boot.** Two of these
  fields live in panels rebuilt from `innerHTML` — the nomination box and the
  strategy board's add row — so the element attached to at boot is thrown away on
  the next draw and its replacement had no combobox at all.
- **Arrowing writes the value into the field as it moves**, like a native select,
  and `COMBOSET` guards the `input` event it fires. Without the guard the field's
  own input listener redrew the panel from the name just written, reset the
  highlight and made the second arrow press a no-op. It is also what keeps Enter
  working: two of these fields carry their own Enter handler, registered first and
  therefore running first, so if Enter had to commit the highlighted row it would
  read a value the handler had already taken. With the value written on the way
  past there is nothing to commit.

---

## Working on this together

**Before opening a pull request, and again before merging one, check that the
code you touched has not changed underneath you.** This applies to everyone —
human or Claude, every time, no exceptions for a small diff.

```
git fetch origin main
git log --oneline <your-branch>..origin/main            # has main moved?
git log --oneline <base-sha>..origin/main -- <files>    # did anyone touch what you touched?
git status --short                                      # is your tree clean?
```

If `main` has moved: merge it into your branch, re-run `node tests/test.js` and
`node tests/smoke.js`, and only then open or merge the PR. Never merge a branch
whose base has moved without re-running the tests — a clean textual merge of this
file proves nothing about whether the two changes still work together.

This matters more here than in a normal repo, and for one reason: **the whole app
is a single 333KB file.** Two people working on `deploy/index.html` for more than
a day or two will collide, and a conflict in that file is miserable to resolve by
hand. So:

- Keep branches short-lived. Merge within a day or two rather than letting a
  branch run for weeks.
- Pull `main` into your branch regularly while you work, not once at the end.
- Say what you are touching before you start, if someone else is active.

**Roster data is not a merge concern — it is a data-loss concern.** `deploy/index.html`
carries the `SEED` rosters and the PINs. Merging the file merges the *code*; league
data edited on two branches ends up an arbitrary mix of both. Roster changes belong
in the app, which writes them to Netlify Blobs. Edit `SEED` only to correct the
original spreadsheet, and never to record a transaction.

**Never merge a red or conflicted PR.** Netlify builds a deploy preview for every
PR (site `symphonious-elf-169404`). Open it and confirm the header chip reads
"shared · N transactions" rather than "this device only" — that is the one check
that proves the function bundled and the Blobs store is reachable. A preview that
renders correctly but says "this device only" is a broken deploy that looks fine.

---

## Telling an open tab a new build is live

**Bump `<meta name="ll-build">` in `deploy/index.html` on every deploy that
changes the page.** An open tab keeps running the code it loaded, and a browser
can load a cached copy (GMs saw the old dialog after the 2026-10-09 deploy until
a hard refresh). `checkVersion()` fetches the live page uncached 20 seconds after
load, every 15 minutes, and when the tab comes back into view (at most every 5),
and a different build shows a **Reload** bar at the bottom. It never reloads by
itself — a GM may be halfway through a bid. Forget the bump and nothing breaks;
the bar simply does not appear.

## Tab badges

**Trades** counts offers waiting on the signed-in club's answer (every pending
offer for the commissioner login). **Chat** (and the More button) counts posts by
somebody else since this browser last had the room open (`ll_chatseen`). The
chat count does not download the room: about once a minute the poll adds
`&chat=<last seen ts>&me=<club>` to `?key=all`, and `state.mjs` answers with
`chat:{rev,ts,n}`. A browser that has never opened chat starts at zero.

## Best for tonight

`tonightLineup()` is the lineup's **Best for tonight** button: every unlocked slot
is cleared and refilled in two passes — players whose NBA club plays tonight
first, then anyone left — each scarcest slot first, best rated first. Locked men
stay put. It needs tip-off times (the feed or the commissioner's override) and
says so when there are none.

## Nightly stats feed

Box scores come from **ESPN's public site API** (free, no key):
`site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=YYYYMMDD`
for the night's games, then `summary?event=<id>` per game. **Not cdn.nba.com or
stats.nba.com** — the NBA's CDN answers 403 to Netlify's servers. `/api/schedule`
used to read it, never got a schedule, and so no lineup ever locked; it now reads
ESPN's scoreboard for the one date asked (`sched-YYYY-MM-DD`, refreshed every 30
minutes on the day, postponed games left out).
Do not scrape Basketball-Reference: it prohibits it.

- `lib/stats.mjs` — pure parsing and date logic, imports nothing
  (`tests/stats.test.js`). Columns are read by key name, never position.
- `lib/feed.mjs` — fetch, store, report. Shared by both functions below.
- `stats-nightly.mjs` — scheduled hourly 09:15–13:15 UTC. The first run does the
  work; later ones only re-check nights that were not final or did not fit the
  ~22s budget (scheduled functions get about 30s).
- `stats.mjs` — `GET /api/stats` (index and last run), `?day=YYYY-MM-DD` (one
  night), `?test=YYYY-MM-DD` (fetch from ESPN without storing, any season type),
  `POST ?run=1` (run now, throttled to once per 5 minutes).

Every run re-reads **last night plus the five before it**, because the NBA
corrects box scores for days afterwards. A night is rewritten only when it
changed, and each correction is listed on that night in `daily-index`.

One blob per night, `daily-YYYY-MM-DD` (state.mjs strips `/` from keys):
`{date, games:{id:{final,home,away}}, players:{espnId:{n,t,s}}}`. `s` uses
RATER's keys (`FG FGA FT FTA P3 TRB AST STL BLK TOV PTS MP`). Players who did
not play have no row. Names are ESPN's spelling — route them through `canon()`.

Regular season only by default. Set `STATS_TYPES=1,2` in Netlify's environment
variables to let preseason in for testing.

---

## The preseason tournament

A trial run of the feed and scoring on the last preseason nights, for fun
(2026-10-13 to 10-16, the league's idea). `S.cfg.pre = {on, from, to}` in
settings; the Commissioner tab's **Preseason tournament** panel starts it, ends
it, fills empty lineups and rescores.

- While it is on and today is one of its nights, `lineupsOpen()` is true in the
  offseason — every lineup gate asks `lineupsOpen()`, not `seasonLive()`. No
  game cap and no IR in the tournament; the lineup header says so.
- **Start** fills every club whose lineup is empty with `bestLineup()` (the
  Best for tonight rule) and records it with `/api/lineups`, so nobody has to do
  anything; the morning carry-forward keeps it each night. GMs may change theirs.
- The feed fetches preseason games (ESPN type 1) **for those dates only**
  (`preRange()` in `lib/feed.mjs`) and marks a night `pre` in `daily-index` when
  every game is preseason. Season scoring skips `pre` nights; `runPre()` in
  `lib/scorerun.mjs` scores them into `score-pre` (no cap, rescored every run, also
  written as `score-YYYY-MM-DD` so My Team's Results box shows them).
  `score-nightly` runs it after the season's scoring. `GET /api/score?pre=1`,
  `POST /api/score?run=1&pre=1`.
- The standings card (`drawPre()`) sits on Contracts and My Team until the
  season goes live.

**The trial found a real bug:** `fetchNight()` stored each game without its
tip-off, and scoring finds every player's lineup as of his tip — so every player
would have been "no game" and nothing would ever have scored. Games now keep
`tip` (normalised to a full ISO string, since ESPN's `…T23:30Z` sorts after
`…T23:30:00.000Z` as a string) and `ty`, the season type. Checked end to end on
Oct 12's real preseason box scores.

## Lineup history

The page keeps only a club's **current** lineup (`S.teams[t].lu`, in `rosters`),
carried forward until changed. Scoring needs the lineup **as of each player's
tip-off**, so every save is also recorded by `/api/lineups`:

- Each save is its own blob, `luh/<league date>/<club>/<server ISO>-<rand>`.
  Append-only by construction; nothing is ever overwritten.
- The time is the **server's**, never the browser's.
- The page calls `logLineup(team)` after every lineup change (`setSlot`,
  `autoLineup`, `clearLineup`, and moving a starter to IR). A failed post shows a
  toast; it never blocks the save.
- The nightly job's first run writes a `carry` entry for every club with a lineup
  and nothing recorded yet that day, so an untouched lineup still has a baseline.
- Scoring uses `lineupAt(entries, tip)`: the last entry at or before the tip.
  A change after a game starts therefore cannot reach that game, whatever the
  browser lock did. Tests: `tests/lineups.test.js`.

**A player who leaves a club leaves its lineup.** `commit()` runs
`pruneLineups()` before every save that touches `rosters`: any slot holding
someone the club no longer has active (released, traded, signed away, out of
contract, on the IR) is cleared, and the new lineup is posted to `/api/lineups`.
Without it a released man stayed in his slot and kept scoring for the club that
cut him. It lives in `commit()` so a new roster path cannot forget it.

**A blob key must never hold `?`, `#` or `%` (2026-10-27).** `@netlify/blobs`
puts the key into the request URL as it is, so the server percent-decodes it on
the way in. The club segment was `encodeURIComponent(name)`, which stored
"Boozer? I Hardly Know Her." (Christman, renamed 2026-10-19) with a literal
`?`, and every read of that key cut it off at the `?` and found nothing. All
of that club's lineups were written and none could be read: its saves, its
morning carries and the commissioner's overrides. So it scored zero every
night, and Oct 20–25 were patched by hand with `clubfix`. The segment is now
letters, digits and `. _ -` only, and `getListed()` reads the old keys by
escaping them. Use `getListed()` for any key that came back from `list()`.

Each entry carries `cid`, the club's permanent id (next section), beside `club`,
the name it went by at the time. Scoring groups by `cid`.

## A club's permanent id (2026-10-17)

A club name is a label and changes (the preseason tournament split a club's
stats when its manager renamed it). **`S.teams[t].id`** (`c_…`) never changes;
lineup history, scores and game counts are filed under it, and the name is
looked up from it only when something is displayed. It is never drawn or typed
anywhere in the page, but it is not secret — `/api/state` has no auth.

- **Stamped by the server**, not the page, so two browsers cannot invent two ids
  for one club: `state.mjs` runs `stampIds(prev, next)` on every `rosters` write
  (a club keeps the id the server has for that name; a new one gets a fresh id),
  and `ensureIds()` (`lib/clubids.mjs`) covers clubs written before this. A
  rename moves the whole club object, so the id travels with it.
- `lib/clubs.mjs` (pure, `tests/clubs.test.js`): `keyOf(ref, ctx, at)` turns an id
  **or a legacy name** into the id (legacy names go through the rename journal,
  `currentName()`, dated by `at`); `daysByName()`/`byClubName()` turn stored
  id-keyed records back into current names for the page and the digests.
- `recordLineup()` writes `cid`; `scoreNight({resolve})` groups lineups, and keys
  its `clubs`, by id; `score-<season>`, `score-pre` and `score-YYYY-MM-DD` hold id
  keys. **`/api/score` and the digests return names**, so the page did not change.
- **Backfill**: `migrateIds()` stamps `cid` on every old `luh/…` blob and re-keys
  the score indexes, resolving old names once (marker `clubids-migrated`; it runs
  at the start of `runScore`/`runPre`). `GET /api/score?ids=1` is a dry run that
  lists what every old name resolved to; `POST` runs it now. Anything it cannot
  resolve is listed under `unresolved` and left alone.
- Do not key new stored records by club name. Use `rosters[name].id`.

## Which NBA club a player is on

Locks need each player's NBA club to know whose tip-off freezes him. `NBATM` is
last season's hand-made table: it has no rookies and goes stale with every
trade. `/api/players` serves ESPN's 30 current rosters (`nbaplayers`, refreshed
when older than six hours and every morning by `nba-players-daily.mjs`), and the
page's `nbaTeamOf()` reads it first, falling back to `NBATM`.

The commissioner can map a roster name to an ESPN name on the Commissioner tab
("Names ESPN does not know", which lists every contracted player ESPN does not
list). That map is `settings.espn`, separate from `settings.alias` on purpose:
`alias` points at a RATER name and feeds `canon()`, so reusing it for ESPN
spellings would break the rater for that player. Both the page (`espnTeamOf`)
and scoring (`keysFor`) read `settings.espn` first.

Matching goes through `nameKey()` (letters only, accents and Jr/II/III dropped),
which exists identically in `lib/nba.mjs` and the page. Names that differ by
whole words go in `ESPNNAME`, also in both places — today Ron Holland → Ronald
Holland II and Mouhamadou Gueye → Mouhamed Gueye. Every rated player was checked
against ESPN on 2026-10-08; the ~100 others without a match are unsigned.
Tests: `tests/nba.test.js`.

## Contracts in the what-if roster (2026-12-16)

My Team's what-if roster (`#labWrap`) carries contracts. A **Stats / Contracts** toggle
(`LABMODE`, `ll_labmode`) swaps the table for each player's club and salary across five
seasons (`labSeasons()`), with a payroll footer. Each row's **Contract** button opens
`#dlgLabC` (`openLabC()`): first-year salary, length, start season and Bird raises fill the
seasons through `escalated()`, and any season can be typed over. A saved assumption is
`LABC[canon name] = {y}` (`ll_labc`, this browser only, never committed); one equal to the
real deal is dropped. `labDeal(n)` is the one answer (assumption, else the real contract
via `labEntry()`, else none). A **Payroll** card (`labPayHtml()`, pure `labPayroll()`)
heads the totals: payroll, cap room, hard-cap room and players owed per season, against
today's cap, plus the seeded club's released salary this season. Assumptions outside league
rules (under the minimum, over four seasons) are flagged in the dialog, not refused.

## Punting and compare on the Players list (2026-12-15)

- **Punt bar** (`#rPunt`, `drawPuntBar()`, `PUNT`, `ll_punt`, `setPunt()`): nine chips over
  the list on Ratings, Stats and Contract. A pressed category leaves every z-score
  (`raterOpts()` passes `cats`), so the field is re-rated on what is left. Each rank
  carries its move from the nine-category rank (`.rkd`, text in CSS `content` so the
  CSV export stays clean) and PR the nine-category PR under it. PR everywhere else
  (`ratings()`) stays on all nine. Hidden while the old dynamic rater is on.
- **Compare** (`CMP`, up to `CMPMAX` 6, this visit only). **A Compare switch** beside the
  view toggle (`#rCmpTog`, `CMPON`, `setCmpOn()`): off, the table is exactly as it was
  (no control in it: a + on every row widened the rank column 40 → 74px and pushed PR
  off the edge, 2026-12-15); on, each rank carries a tick box (`button.cmpadd[data-cmp]`)
  and the tray (`#rCmpTray`, above the table, league request) lists the picks, the
  **Quick add** buttons and Compare N, Clear and Done. The tray stays while anyone is
  picked. `#dlgCmp` (`drawCmp()`): the players side by side on the same period, basis and
  punts — club, position, games, missed, each category's number and z-score (best of the
  group outlined), PR and rank (and the nine-category ones when punting), salary,
  injury; full screen on a phone, where players are added by name. **Quick add** lives in
  the tray, not the window (`cmpQuickHtml()`, `cmpQuick()`): Top 5 of the list (`RATERLAST`, the list as filtered and sorted), My
  starters (My team when no lineup), My watch list. Mockups of the options:
  claude.ai/artifact/UVYC88akvan7PRFtaDL45Q (A, the switch, was chosen).
  **The player card has Add to compare** (`[data-cardcmp]`, `cardCmpHtml()`,
  `drawCardCmp()`), and Compare N players once two are picked. Picks match through
  `canon()` (`cmpHas()`).
- **Contract view has a sortable PR column** (`data-k="tot"`), following the punts.

## Sorting My Team by a column (2026-12-15)

The lineup table's headings sort (`data-lusk`, `.lusk`): GP/MIN, the nine, PR; on
Ratings the z-scores, on Trending PR7/15/30/Season/Rank, on Contract the four
seasons, years and year acquired. **Starters, bench and IR each sort on their own**
and nobody crosses sections; a starter keeps his slot chip, empty slots last. Click:
best first (fewest TO, best rank), then flipped, then slot order. `LUSORT = {m, k,
d}` (`ll_lusort`), ignored in another view; `luSortNext()`/`luSortBy()` are pure;
`sval()` in `drawLineup()` reads the same numbers the row shows.

## Stat filters on the Players list (2026-12-15)

`#rSF`, under the punt bar: pick a stat, "at least" or "at most" and a value; each
filter is a chip (`drawSFBar()`), all must hold (`sfPass()`). `SFILT`, kept in
`ll_sfilt`, at most 12; a second filter on the same stat and direction replaces the
first. Stats: the nine, FGA, FTA, MIN, Games, PR (`RSFKEYS`; `SFKEYS` is the stat
correction form's). Values follow the stats period and **Per game / Totals**
(`sfVal()`: totals scale by games, MIN stays per game); FG% and FT% are typed in
percent (50 = 50%). A man with no line fails every filter. **It filters only**: the
field is still rated as a whole, like search and club.

## Holiday looks (2026-12-15)

By league date (`holidayKind()`, `holidayApply()`, checked every minute), every theme,
all `pointer-events:none` and clear of the controls:

- **Christmas, Dec 21-30** (`html.xmas`): twinkling lights hanging from the masthead
  (`.xlights`), a Santa hat on the mark (`.xhat`), "Merry Christmas" (`.xchip`, not on
  a phone), light snow (`#xsnow`) on Home only (`snowSync()`, called by `goTab()`).
- **New Year, Dec 31-Jan 1** (`html.ny`): gold, silver and midnight bunting in the same
  strip, a party hat, "Happy New Year <year>" (`nyYear()`: Dec 31 names the year to
  come), sparse confetti and a small firework near the top every few seconds.

Snow, confetti and fireworks are off under reduced motion. Preview in the console:
`holidayApply('xmas')`, `holidayApply('ny')`, `holidayApply(false)` to clear.

## Tonight so far on Home (2026-12-15)

`#homeTonight`, at the top of Home's left column, `drawHomeTonight()` (called from
`drawHome()`), data from `tonightHome(T)`. The signed-in GM's club only, never the
commissioner login, and only while `liveWanted()` (games on, not all final) and the
live blob has the club (`liveTotals()`). **Club totals only, no player lines** (league
request): roto points tonight and place, before and with tonight added
(`standingsFor()` both ways, as `liveRace()` does); games in (`GP`), starters playing
and to come; the nine categories with ▲/▼ and the new place where a category's season
place moved. **FG% and FT% are rates alone here**, an exception to the volume rule
below, by league request: a glance card; the Tonight view on My Team has the makes and
attempts. Rewritten only when its HTML changed. Mockup:
claude.ai/artifact/9JXG75tQXKeiYChrCnxA2F (B chosen).

## Pickups elsewhere (2026-12-14)

Who is being added and dropped in other fantasy games. `lib/trend.mjs` (pure,
`tests/trend.test.js`). No site publishes raw add/drop counts except Sleeper, so:

- **ESPN**: `% rostered` (`ownership.percentOwned`) and ESPN's own change figure,
  read from the same fantasy list as the positions in `fetchPlayers()` (falling
  back to the `kona_player_info` view if that list does not carry it). One snapshot
  per league night goes in the `ownlog` blob (35 nights); `ownTrend()` gives our own
  1- and 7-night change (`d1`, `d7`, over `span` nights until a week is kept).
  Carried on `nbaplayers` as `players[id].own = {p, c, d1, d7, span}` (`ownv` 1).
- **Sleeper** (public, no key): adds and drops in the last 24 hours
  (`fetchSleeper()`, `nbaplayers.sl = {at, hours, by: {nameKey: {a, d}}}`); names
  from its player dump, cached a day in `sleepernames`. Run in parallel with the
  rosters. If Sleeper does not answer for the NBA, the columns read dashes.
- **Yahoo** is not read: its API needs an OAuth app, and its pages may not be
  scraped. The figures are not averaged across sites: ESPN's is a percentage,
  Sleeper's a head count.
- Page (2026-12-14, merged into **Trending**): the Players list's Trending view
  carries PR7/15/30/Season/Rank **and** the pickup columns (`buzzCells()`): a one-word
  **Trend** (`buzzTrend()`/`buzzChip()`: ESPN's 7-day change, 5+ points is "Hot
  pickup"/"Dropping fast", 1+ "Being picked up"/"Being dropped"; else Sleeper's net,
  50/10), ESPN %, Today, Week, and "Sleeper 24h" as "+312 −20" (counts on hover; a man on
  neither of Sleeper's top-200 lists reads "Quiet" once Sleeper has answered); a plain-words note above it (`#rBuzzNote`). A
  stored `ll_pview` of `buzz` opens Trending. Every roster table (My Team and League ›
  Clubs, both `drawLineup()`) has the same in its Trending view, short to fit the
  grid's tracks (`buzzLuCells()`, `BUZZH`: Trend, ESPN, Week, Sleeper net). The player
  card's "Pickups" line (`buzzLine()`) says it in a sentence; Commissioner › Stats and
  scoring has a **Pickup trends** row. `ownOf()`/`slOf()` use the same name route as
  `espnPosOf()`. Information only.

## Injuries come from ESPN

ESPN's team rosters carry each athlete's `injuries`; `injuryFrom()` in
`lib/nba.mjs` keeps the newest as `inj: {s, d, r, at}` (status such as "Out" or
"Day-To-Day", what, expected return, reported) on the player in `nbaplayers`,
refreshed with the rosters (six hours, and every morning). The page reads it into
`NBAP.inj` through the same name route as the headshots (`injOf()`), and
`injTag()` draws the chip — **OUT** red, **DTD**/Q/D amber — with the detail on
hover. `addHeadshots()` adds it to every name it touches; the lineup rows carry it
directly, and **the player card always has an Injury line** (`injLine()`) —
the report, "none reported", or why there is nothing yet — so a GM knows where to
look. A cached `nbaplayers` from before injuries were read (no `injv`) is
refreshed at once instead of waiting out its six hours. The Commissioner tab's
Stats and scoring panel shows **Injury report: N listed**, which is how to tell
whether ESPN's format is being read at all. **Information only**: nothing benches, cuts or
blocks a player because of it. Tests: `tests/nba.test.js`.

## Positions come from ESPN

Lineup eligibility (`posSet()`) takes the first answer of: the commissioner's
override (`S.cfg.pos`, the Position field on Edit — only a *change* to the
prefilled value is saved, and blanking it hands the player back to ESPN), then
**ESPN's fantasy eligibility**, then the club sheet's `p`, then the rater's
position. The eligibility is ESPN's own fantasy game's player list
(`lm-api-reads.fantasy.espn.com/apis/v3/games/fba/seasons/<end year>/players?view=players_wl`,
public, `X-Fantasy-Filter` header), fetched with the NBA rosters in
`fetchPlayers()` and carried on `nbaplayers` as `el` ("G, F"). Only the
single-position slot ids count (0 PG, 1 SG, 2 SF, 3 PF, 4 C, 5 G, 6 F) — the combo
slots would make a pure centre "F/C". A failed fantasy fetch keeps the last
positions. On 2026-10-13 it covered all 134 contracted players and differed from
the sheet on 47 (25 of them blank).

A starter whose position no longer fits his slot is **shown and warned about,
never cleared** — a browser that has not loaded ESPN's positions would judge by
the sheet and clear a valid starter. Tables showing a rostered player's position
read `posShow()`, the same answer.

## Scoring

`lib/score.mjs` is the rule (pure, `tests/score.test.js`); `lib/scorerun.mjs`
reads and writes; `score-nightly.mjs` runs at :45 past each stats hour
(09:45–13:45 UTC), half an hour after the stats job, with its own time budget.

For each player in a night's box scores: find his game's tip-off (from the
night's games, by his NBA club), take each club's lineup **as of that tip-off**
(`lineupAt`), and if he is in a slot the club started him. Then:

- **One game per slot per night.** The first man to tip in a slot keeps it; a
  second man in the same slot that night is `reused` and does not count. The
  page's lock forbids that swap, but the lock is browser-only — this is the
  server-side half of it.
- **The game cap, top-down** (league decision, 2026-10-08). GMs manage their own
  games. When a night would take a club past 920, its starters count in slot
  order — C, G1–G4, F1–F4, U1–U6 — until the cap, and the rest go under `over`.
  At 919 with ten starters playing, only the centre counts.
- Names: `keysFor()` tries the roster name, `NAMEFIX` (a copy of the page's),
  `ESPNNAME`, and the commissioner's `settings.alias`, all through `nameKey()`.
- Club names go through the rename journal (`currentName()`), both for lineup
  history and for summing a season — **except a club that exists today, which is
  its own current name whatever the journal says.** The live journal records N.
  Daman renamed three times and never back; without that guard every N. Daman
  stat would have been filed under "Hello" (found 2026-10-09, before any game).

Every run rescores the stats feed's window (last night + five) **oldest first**,
because a correction early in the window changes how many games every later
night starts from. Nights before the window are settled. A stored night that was
never scored is caught up.

Written: `score-<season>` (`{days:{date:{club:totals}}, lastRun}`, the whole
season, small) and `score-YYYY-MM-DD` (one night in full: `counted`, `over`,
`reused`, and box-score players nobody started). `GET /api/score` adds
`standings`, computed on read so it can never disagree with the nights.
`POST /api/score?run=1[&day=D]` rescores now.

**Checking it.** My Team has a **Results** box with a Day / Week switch, arrows,
a date picker and Latest. A day shows each starter's box score and whether he
Counted, went Over cap, or was in a Slot reused, plus Bench players who played
and the points left there. A week (Monday–Sunday) sums each player's nights per
outcome. The Standings table on Team trends has a period picker: the season, or
any week with a scored night, re-ranked by `standingsFor()` — the same roto rule
as `seasonStandings()` in lib/score.mjs, kept identical by hand.

In season, My Team's header shows **Games played** (real, from scoring) beside
**Projected games, full season** (the roster's projection). The projection was
once labelled "Game slots used", which read as a real count. The
Commissioner tab's **Stats and scoring** panel shows when each job last ran,
errors, nights stored and corrections picked up, with Fetch stats now / Rescore
now buttons.

The page reads `/api/score` once a day (`loadDaily`): the **Standings** table at
the top of Team trends, the 15-day chart (`DAILY` is `score.days`, already in
the chart's shape), and the lineup screen's games pill and **over-920 warning**,
which names, in slot order, the starters who would not count tonight.

---

## The digests

Two emails, each a GM's choice (`S.teams[t].daily`, `S.teams[t].weekly`, set in
the Email dialog and on Settings). Both are about **how the season is going, not
the cap**. `lib/digest.mjs` gathers the data (no Netlify import; tested with an
in-memory store); `lib/format.mjs` lays it out (pure). `daily.mjs` sends both at
12:00 UTC, after scoring; the weekly only on Mondays, for the Monday–Sunday just
finished. `digest` and `digestw` stop a re-run sending twice. A stats failure
drops a section, never the mail.

- **Daily:** place and movement and the gap to the club ahead
  ("3rd of 9 (up from 4th) · 54.5 roto points · 2.5 behind Osborn for 2nd"), last
  night's counted starters, **points left on the bench**, anyone over the cap or
  in a reused slot, **tonight** (starters with no game, empty slots, bench players
  who do have one — left out entirely if tips or ESPN's rosters are missing, since
  it would otherwise call everyone idle), and yesterday's roster moves.
- **Weekly:** the race with each club's movement, the week's own rank, **where the
  points are close** (`categoryPicture()`: within 3% of the club above is +1 within
  reach, of the club below is −1 at risk; 8% clear of the club below is surplus),
  **who has what you need** (`tradeAngles()`: managers with surplus in your
  within-reach categories — names only, never players, league decision), **games
  pace** against the 920 cap with a projected finish, **pickups left** (minimum
  signings affordable under the hard cap, limited by open active spots — the
  league has no add limit), and the week's best performers, yours and the league's.

Moves in either digest are **roster moves only** (`movesOn()`/`movesBetween()`:
sign, cut, trade, and not nominations, which are logged as `sign`). In season every
lineup change is an `edit`, and a digest listing forty of them is not a digest.

**The weekly opens with one or two tweets** (`lib/tweets.mjs`) in the voice
of NBA writers about the week — ten voices in `VOICES`: Zach Lowe, Bill Simmons,
Nate Duncan, John Hollinger, Kevin O'Connor, Brian Windhorst, Shams Charania,
Kevin Pelton, Tim Legler, Ethan Sherwood Strauss
(`weekStory()`): the biggest moves if there were any (`biggestMoves()`: executed
trades first, then the dearest signings), and always the race — the season table
with climbs and slides, the best and worst weeks, the standout player lines. A
week with no transactions still gets tweets; a week with no games gets none.
Claude writes them inside the Monday run — `claude-opus-5-5`, effort `medium`,
server-side `fallbacks: "default"`, a JSON-only reply checked by `parseTweets()`
(listed author, ≤280 characters, at most two). Fully automatic and fully optional:
no `ANTHROPIC_API_KEY` in Netlify, an API error, a refusal or unparseable output,
and the weekly goes out without them. One request a week, cached under
`tweets-<monday>` and shared by every club's email. They carry only the writer's
name — no "parody" label and no handle, at the league's request (2026-10-09; it is
a private nine-person league) — and the prompt keeps them to this league's own
moves: no invented real-world news, nothing personal. Uses `@anthropic-ai/sdk`, pinned in
`deploy/package.json`. Tests: `tests/tweets.test.js` (the SDK import must resolve —
`npm install` in `deploy/` first, or an import-map stub in a browser).

`/api/notify` kind `digest` sends yourself today's daily, or with `weekly:true` last
week's weekly, whether or not yours is switched on — the two "Send me…" buttons.

Mail goes through **Resend** (plain fetch in `lib/league.mjs`), not Netlify, so
the free Netlify plan is enough. It needs `RESEND_API_KEY` and `MAIL_FROM` in
Netlify's environment variables and the sending domain verified at Resend; the
domain's DNS is at **Porkbun**. With no key, every send is a quiet no-op.

---

## Not yet built

- CSV import. Export is built; see the commissioner's player table above for what
  reading a file back in would have to get right.
- Auto-advancing the auction. The snake says who is on the clock, but nothing
  times a nomination out or nudges a GM who has wandered off.
- **Checking scoring against the old platform** for the first week or two
  before relying on the site alone. The past platform let clubs finish at
  925–927 games; this one stops at exactly the cap.
- **Daily stat accrual.** The lineup structure is built — slots, eligibility,
  bench, IR, lock — but nothing counts a night's box score against a started
  player yet. The feed (above) supplies the box scores; `startedOn(club)` is the
  hook for who started.
- Optimising a lineup beyond `autoLineup()`'s "best available who fits, scarcest
  slot first". A real optimiser needs the daily feed and the schedule.
- Multi-year weighted projections and historical comps.
- Deriving rosters from the transaction log rather than storing them directly.
  The log is already a complete append-only record, so this is possible whenever
  it is worth the rewrite. Do not attempt it during a draft.


---

## Added 2026-10-25

- **Stat corrections.** `lib/statfix.mjs` (pure, `tests/statfix.test.js`): the
  commissioner's per-night, per-player overrides live in the `statfix` blob and are
  laid over a stored night by `readNight()` in `scorerun.mjs` every time it is
  scored or fed to the rolling stats. They are kept apart because the feed rewrites
  a night whenever ESPN's copy changes. `POST /api/stats?fix=1` (commissioner login
  or a deputy, by PIN) sets/removes one and rescores that night; `GET
  /api/stats?fixes=1` lists them. UI: Commissioner › Stats and scoring › Correct a
  stat line (`sfWire()`).
- **Free agent list** is drawn by `render()` itself, not by `drawMe()`, which skips
  while My Team is hidden — that left Players › Free agents empty until a filter
  was touched.
- **Signing onto a full roster** opens `dlgSignDrop` (`openSignDrop()`): the GM picks
  who to drop; `signPlayer(…, {drop})` releases then signs, logging a `cut` entry.
- **Lineup slot select** offers "Move to bench", "Move to an open spot" (`@<slot>`
  values) and the bench swaps.
- **Lineup override.** `POST /api/lineups?override=1` `{from, pin, club, day, s}`
  (commissioner or deputy, by PIN) records a lineup entry with `src:"override"` for
  a whole night; `lineupAt()` prefers the newest override over every ordinary save
  that day, and the call rescores the night and rebuilds the rolling stats before
  returning. UI: Commissioner › Set a club's lineup for a night (`loWire()`).
  `isCommissioner()` now lives in `lib/league.mjs`.
- **Rights lapse** (`rightsLapsed()`): in season an unsigned player has no Bird,
  Early Bird or restricted rights; derived, nothing rewritten.
- **Club-night totals and the scoring check.** `POST /api/score?clubfix=1`
  `{from, pin, day, club, totals|remove}` sets a club's own totals for one night in the
  `clubfix` blob (by club id); `applyClubFix()` lays it over the score index on every
  write, so a rescore cannot undo it. `GET /api/score?diag=1&club=&day=`
  (`lib/scorediag.mjs`) reports what scoring sees for one club — the id its name
  resolves to, the lineup entries that resolve to it, each starter's box-score match
  — and the first problem found. UI: Commissioner › Adjust a club's totals for a night
  (`cfWire()`). `/api/lineups` now resolves a stale club name through the rename
  journal instead of answering 404.
- **Backup.** Commissioner › Danger zone › "Export everything as JSON" downloads
  `league-ledger-<date>.json`: the league slices as the page holds them (the old
  export's shape, at the top level) plus `server.blobs`, every key in the Blobs
  store — score indexes, nightly box scores, rolling stats, lineup history,
  corrections, chat, waivers. `backup.mjs`: `GET /api/backup` lists the keys,
  `POST {keys}` returns up to 60 at a time; the page batches by 40 because a
  function response is capped at 6MB. Read-only. Restoring from it is not built.
- **Tonight's opponent.** `/api/schedule` also returns `opp` (`oppsFrom()` in
  `lib/stats.mjs`, ESPN's style: `"DET"` at home, `"@SA"` on the road); the page
  keeps it as `SCHED.opp`, `oppFor()` folds the codes through `TRICODE`, and
  `tipOf()` carries it. The lineup's Game column leads with it ("DET 8:00 PM ET",
  his own club on the small line); the club page shows "NY DET 8:00 PM". From the
  feed only — the commissioner's tip override has times, not match-ups.
- **Standings refresh every 30 minutes** (`loadDaily()`, `SCORE.got`), not once a
  league date: a tab opened before the morning's scoring or a correction showed
  the old games played all day.
