'use strict';
const assert = require('assert');
(async () => {
  const T = await import('../deploy/netlify/functions/lib/trend.mjs');
  const { nameKey } = await import('../deploy/netlify/functions/lib/nba.mjs');
  // both ESPN shapes
  const a = T.ownFrom([{ id: 1, ownership: { percentOwned: 64.237, percentChange: 3.04 } }, { id: 2 }, { id: 3, ownership: {} }]);
  assert.deepStrictEqual(a, { 1: { p: 64.2, c: 3 } });
  const b = T.ownFrom({ players: [{ id: 7, player: { ownership: { percentOwned: 10 } } }] });
  assert.deepStrictEqual(b, { 7: { p: 10, c: null } });
  assert.deepStrictEqual(T.ownFrom(null), {});
  // snapshots: one per night, newest wins, oldest pruned
  let log = null;
  for (let d = 1; d <= 9; d++) log = T.noteOwn(log, `2026-12-0${d}`, { 1: { p: 50 + d }, 2: { p: 0.05 } });
  log = T.noteOwn(log, '2026-12-09', { 1: { p: 70 }, 3: { p: 5 } });
  assert.strictEqual(log.days['2026-12-09'][1], 70);
  assert.ok(!('2' in log.days['2026-12-09']), 'under 0.1% is dropped');
  assert.strictEqual(Object.keys(T.noteOwn(log, '2026-12-10', { 1: { p: 1 } }, 3).days).length, 3);
  assert.strictEqual(Object.keys(T.noteOwn(log, '2026-12-10', {}).days).length, 9, 'an empty fetch writes nothing');
  const tr = T.ownTrend(log, '2026-12-09');
  assert.strictEqual(tr[1].d1, 70 - 58); assert.strictEqual(tr[1].d7, 70 - 52); assert.strictEqual(tr[1].span, 7);
  assert.strictEqual(tr[3].d1, 5, 'new to the list counts from zero');
  // under a week: from the oldest snapshot
  const short = T.noteOwn(T.noteOwn(null, '2026-12-01', { 1: { p: 10 } }), '2026-12-03', { 1: { p: 16 } });
  const ts = T.ownTrend(short, '2026-12-03');
  assert.strictEqual(ts[1].d7, 6); assert.strictEqual(ts[1].span, 2); assert.strictEqual(ts[1].d1, 6);
  assert.deepStrictEqual(T.ownTrend(T.noteOwn(null, '2026-12-01', { 1: { p: 10 } }), '2026-12-01')[1], { d1: null, d7: null, span: 0 });
  assert.deepStrictEqual(T.ownTrend(log, '2027-01-01'), {});
  // Sleeper
  const names = { 11: 'Nikola Jokić', 12: 'Jabari Smith Jr.' };
  const sl = T.sleeperFrom([{ player_id: '11', count: 40 }, { player_id: '99', count: 5 }], [{ player_id: '11', count: 3 }, { player_id: '12', count: 9 }], names, nameKey);
  assert.deepStrictEqual(sl[nameKey('Nikola Jokic')], { a: 40, d: 3 });
  assert.deepStrictEqual(sl[nameKey('Jabari Smith')], { a: 0, d: 9 });
  assert.strictEqual(T.sleeperName({ first_name: 'A', last_name: 'B' }), 'A B');
  console.log('trend: ok');
})().catch(e => { console.error(e); process.exit(1); });
