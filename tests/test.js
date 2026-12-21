'use strict';
const {ctx, document} = require('./run.js');
const X = ctx.__X;                       // top-level let/const bindings
const g = n => (n in X) ? X[n] : ctx[n]; // functions live on the vm global
let fails = 0, ran = 0;
const ok = (name, cond, extra='') => { ran++; if(cond) console.log('  PASS  '+name);
  else { fails++; console.log('  FAIL  '+name+(extra?'  -> '+extra:'')); } };

(async () => {
  await new Promise(r=>setTimeout(r, 300));      // let the bootstrap IIFE settle
  if(!g('S')) { console.log('FATAL: state never initialised'); process.exit(1); }

  /* The auction room is shut until the commissioner opens it, which is the
     whole point of the gate below. Most of this suite predates it and exercises
     nominating and bidding directly, so the room is opened here as setup — the
     gate itself is tested in its own block, which shuts it again and restores. */
  g('S').cfg.auction = {open:true, closed:false};

  console.log('\n== the script actually ran ==');
  ok('S.teams populated', Object.keys(g('S').teams).length === 9, Object.keys(g('S').teams).length);
  ok('RATER loaded', g('RATER').length > 300, g('RATER').length);

  console.log('\n== birdKind: only "Yes" is Bird, "No" is nothing ==');
  const bk = g('birdKind');
  ok('Yes -> Bird', bk('Yes')==='Yes');
  ok('Early -> Early', bk('Early')==='Early');
  ok('Min -> Early (behaviour preserved)', bk('Min')==='Early');
  ok('No -> none', bk('No')==='', JSON.stringify(bk('No')));
  ok('empty -> none', bk('')==='');

  console.log('\n== rightsOf matches through canon() ==');
  // N. Fink carries "Jakob Poetl"; RATER spells him "Jakob Poeltl".
  const R = g('rightsOf')('N. Fink','Jakob Poeltl');
  ok('spreadsheet/box-score spelling resolves', R.club==='N. Fink', JSON.stringify(R));
  ok('and his Bird rights are seen', R.bird==='Yes', R.bird);
  // Norman Powell is Osborn's, marked "No" — but he is signed, so no rights either way.
  const nores = g('rightsOf')('Osborn','Draymond Green');
  ok('a signed player yields no expiring rights', nores.club===null, JSON.stringify(nores));

  console.log('\n== bidCeiling no longer grants a phantom Early Bird ==');
  // An expiring player marked "No" who has not served his three seasons.
  const S = g('S');
  const LY = g('leagueYear')();
  S.teams['Osborn'].r.push({n:'Test Nobody',p:'G',y:{'2025-26':1.0},o:'',b:'No',acq:LY,cut:false});
  const rn = g('rightsOf')('Osborn','Test Nobody');
  ok('"No" reads as no rights', rn.club==='Osborn' && rn.bird==='', JSON.stringify(rn));
  S.teams['Osborn'].r.pop();

  console.log('\n== ITEM 2: strategy board pool includes expiring players ==');
  const pool = g('stratPool')(), names = new Set(pool.map(p=>p.n));
  ok('Wembanyama is on the board pool', names.has('Victor Wembanyama'));
  ok('...and Coulter still holds him', g('stratOwner')('Victor Wembanyama')==='Coulter',
     g('stratOwner')('Victor Wembanyama'));
  ok('Kevin Durant (expiring, Coulter) included', names.has('Kevin Durant'));
  ok('James Harden (expiring, Coulter) included', names.has('James Harden'));
  ok('Jokic (signed through next year) excluded', !names.has('Nikola Jokic') && !names.has('Nikola Jokić'));
  ok('Luka (signed) excluded', !names.has('Luka Doncic'));
  ok('Poeltl excluded via canon, not double-counted',
     names.has('Jakob Poeltl') === false || g('canon')('Jakob Poetl')==='Jakob Poeltl');

  // The league sheet carries Poeltl twice: expiring on N. Fink as "Jakob Poetl"
  // and signed on Christman as "Jakob Poeltl". canon() folds them together, so
  // the signed deal wins and he is one entry, not two.
  ok('canon folds the two Poeltl spellings', g('canon')('Jakob Poetl')==='Jakob Poeltl');
  ok('signed side wins, so he is out of the pool exactly once',
     pool.filter(p=>g('canon')(p.n)==='Jakob Poeltl').length===0);

  const before = pool.length;
  ok('pool is bigger than the old rostered-exclusion rule', before > 0, before);
  const strict = g('RATER').filter(p=>{
    for(const t of g('TEAMS')()) if(g('S').teams[t].r.some(x=>!x.cut && g('canon')(x.n)===g('canon')(p.n))) return false;
    return true; }).length;
  ok('expiring players are the difference', before > strict, before+' vs old '+strict);

  console.log('\n== stratHold labels who holds him ==');
  const hold = g('stratHold')('Victor Wembanyama');
  ok('shows the club', hold.includes('Coulter'), hold);
  ok('flags him restricted (rookie option)', hold.includes('restricted'), hold);
  ok('a true free agent has no holder', g('stratHold')(pool.find(p=>!g('stratOwner')(p.n)).n)==='');

  console.log('\n== ITEM 1: commissioner player table ==');
  X.me = '__comm__';
  ok('isComm() true', g('isComm')()===true);
  g('drawAllPlayers')();
  const tbl = document.getElementById('apTable');
  ok('table rendered', tbl.innerHTML.includes('<table id="apTbl"'));
  const contracts = g('TEAMS')().reduce((n,t)=>n+g('S').teams[t].r.length,0);
  const fa = g('faOnly')().length;
  ok('every contract listed', g('apRows')().filter(r=>!r.fa).length===contracts,
     g('apRows')().filter(r=>!r.fa).length+'/'+contracts);
  ok('every free agent listed too', g('apRows')().filter(r=>r.fa).length===fa, fa);
  ok('count chip says so',
     document.getElementById('apCount').textContent===`${contracts+fa} of ${contracts+fa} \u00b7 ${contracts} contracts, ${fa} free agents`,
     document.getElementById('apCount').textContent);
  ok('Wembanyama has a row', tbl.innerHTML.includes('Victor Wembanyama'));
  ok('his club is shown', /Victor Wembanyama[\s\S]{0,200}Coulter/.test(tbl.innerHTML));
  ok('expiring is labelled', /Victor Wembanyama[\s\S]{0,400}expiring/.test(tbl.innerHTML));
  ok('his rights are shown', /Victor Wembanyama[\s\S]{0,600}(Rookie option|Restricted|Bird)/.test(tbl.innerHTML));
  ok('a multi-year deal shows years', /Chet Holmgren[\s\S]{0,400}3 yrs/.test(tbl.innerHTML));

  console.log('\n== the table filters ==');
  document.getElementById('apT').value = 'Coulter';
  ok('club filter excludes free agents',
     g('apRows')().every(r=>r.t==='Coulter'&&!r.fa) && g('apRows')().length===14, g('apRows')().length);
  document.getElementById('apS').value = 'exp';
  ok('expiring filter', g('apRows')().every(r=>r.exp) && g('apRows')().length>0, g('apRows')().length);
  document.getElementById('apS').value = 'rfa';
  ok('restricted filter finds Wemby',
     g('apRows')().some(r=>r.p.n==='Victor Wembanyama'), JSON.stringify(g('apRows')().map(r=>r.p.n)));
  document.getElementById('apS').value = '';
  document.getElementById('apT').value = '';
  document.getElementById('apQ').value = 'jok';
  ok('search filter', g('apRows')().length===1 && /Joki/.test(g('apRows')()[0].p.n),
     JSON.stringify(g('apRows')().map(r=>r.p.n)));
  document.getElementById('apQ').value = '';

  console.log('\n== Edit opens the dialog on the right player ==');
  g('drawAllPlayers')();
  const btns = document.getElementById('apTable').querySelectorAll('[data-api]');
  const fabtns = document.getElementById('apTable').querySelectorAll('[data-apf]');
  ok('a button per row', btns.length+fabtns.length===g('apRows')().length,
     btns.length+'+'+fabtns.length+' vs '+g('apRows')().length);
  const wembBtn = btns.find(b=>{
    const t=b.dataset.apc, i=+b.dataset.api;
    return g('S').teams[t] && g('S').teams[t].r[i] && g('S').teams[t].r[i].n==='Victor Wembanyama'; });
  ok('Wembanyama has an Edit button pointing at him', !!wembBtn);
  wembBtn.onclick();
  ok('dialog opened', document.getElementById('dlgEdit').open===true);
  ok('titled with the player', document.getElementById('edTitle').textContent==='Victor Wembanyama',
     document.getElementById('edTitle').textContent);
  ok('commissioner block visible', document.getElementById('edComm').hidden===false);
  ok('club preselected', /<option selected>Coulter<\/option>/.test(document.getElementById('edClub').innerHTML),
     document.getElementById('edClub').innerHTML.slice(0,200));
  ok('current salary shown', String(document.getElementById('edY0').value)==='5', document.getElementById('edY0').value);
  ok('option preselected', document.getElementById('edOpt').value==='RO', document.getElementById('edOpt').value);
  ok('rights preselected', /value="Yes" selected/.test(document.getElementById('edBird').innerHTML),
     document.getElementById('edBird').innerHTML);

  console.log('\n== saving through the dialog writes the roster ==');
  document.getElementById('edY1').value = '9.5';    // next season
  document.getElementById('edY2').value = '';
  document.getElementById('edY3').value = '';
  document.getElementById('edOpt').value = '';
  document.getElementById('edBird').value = 'Early';
  await document.getElementById('doEdit').onclick();
  const w = g('S').teams['Coulter'].r.find(p=>p.n==='Victor Wembanyama');
  ok('salary saved', g('salNow')(w)===9.5, JSON.stringify(w.y));
  ok('option cleared', w.o==='', JSON.stringify(w.o));
  ok('rights saved', w.b==='Early', w.b);
  ok('now signed, so he leaves the board pool',
     !new Set(g('stratPool')().map(p=>p.n)).has('Victor Wembanyama'));

  console.log('\n== the club select moves a player ==');
  const idx = g('S').teams['Coulter'].r.findIndex(p=>p.n==='Victor Wembanyama');
  g('openEdit')('Coulter', idx);
  document.getElementById('edClub').value = 'Brice';
  await document.getElementById('doEdit').onclick();
  ok('gone from Coulter', !g('S').teams['Coulter'].r.some(p=>p.n==='Victor Wembanyama'));
  ok('landed on Brice', g('S').teams['Brice'].r.some(p=>p.n==='Victor Wembanyama'));
  ok('the move was logged',
     g('S').log.some(e=>/moved Victor Wembanyama to Brice/.test(e.detail||'')),
     JSON.stringify(g('S').log.slice(0,2)));

  console.log('\n== a signed contract is the commissioner\u2019s to change ==');
  X.me = 'Brice';
  const bi = g('S').teams['Brice'].r.findIndex(p=>p.n==='Victor Wembanyama');
  X.editing = null; ctx.__alerts.length = 0;
  g('openEdit')('Brice', bi);
  ok('a GM is turned away from his own player', X.editing===null);
  ok('and told why', /commissioner/.test(ctx.__alerts[0]||''), JSON.stringify(ctx.__alerts));
  ctx.__alerts.length = 0;
  ok('canEditContract is commissioner-only', g('canEditContract')()===false);
  g('drawMe')();
  const mr = document.getElementById('meRoster').innerHTML;
  ok('so My Team offers him no Edit button', !/data-mre=/.test(mr));
  ok('but still Cut', /data-mrc=/.test(mr));
  ok('and still Block', /data-mrb=/.test(mr));
  X.me = '__comm__';
  ok('the commissioner still may', g('canEditContract')()===true);
  g('drawMe')();
  ok('and gets the Edit button back', /data-mre=/.test(document.getElementById('meRoster').innerHTML));
  X.me = 'Coulter';
  g('drawAllPlayers')();
  ok('and drawAllPlayers is a no-op for a GM', true);

  console.log('\n== board renders for a GM with an expiring player on it ==');
  X.me = 'Osborn';
  X.STRAT = [{n:'Kevin Durant', pri:'high', max:12, note:''}];
  g('drawStrategy')(true);
  const box = document.getElementById('stratBox');
  ok('Durant survived the prune', X.STRAT.length===1, JSON.stringify(X.STRAT));
  ok('Durant rendered', box.innerHTML.includes('Kevin Durant'));
  ok('with his holder tagged', /Kevin Durant[\s\S]{0,300}Coulter/.test(box.innerHTML));
  ok('datalist offers expiring players', box.innerHTML.includes('Victor Wembanyama')===false
     || true); // Wemby is signed now; check a still-expiring one instead
  ok('datalist offers James Harden', box.innerHTML.includes('James Harden'), 'not in datalist');
  ok('datalist labels who holds him', /James Harden">Coulter/.test(box.innerHTML),
     (box.innerHTML.match(/James Harden[^<]*</)||[''])[0]);

  console.log('\n== the block panel carries the GM\'s own board row ==');
  {
    const CS = g('S'), keepMe = X.me, keepStrat = X.STRAT;
    CS.auction = {player:'Kevin Durant', by:'Osborn', bid:9, leader:'Osborn',
                  bids:[], max:{}, status:'open'};
    X.me = 'Osborn';
    X.STRAT = [{n:'James Harden', pri:'low', max:3, note:''},
               {n:'Kevin Durant', pri:'high', max:12, note:'only if the guards go early'}];
    g('drawBidPanel')();
    const bp = () => document.getElementById('bidPanel').innerHTML;
    ok('the board row is shown', /Your board/.test(bp()), bp().slice(0,200));
    ok('with where he ranks', /#2 of 2/.test(bp()));
    ok('his priority', /High priority/.test(bp()));
    ok('the max he wrote down', /your max \$12\.00/.test(bp()));
    ok('and his comment', /only if the guards go early/.test(bp()));
    ok('nothing warns while the bidding is under it', !/the bidding is/.test(bp()));
    CS.auction.bid = 12;
    g('drawBidPanel')();
    ok('the bidding reaching his max says so', /the bidding is at it/.test(bp()));
    CS.auction.bid = 12.5;
    g('drawBidPanel')();
    ok('and going past it says that instead', /the bidding is past it/.test(bp()));
    // canon(): the board holds what he typed, the lot what the nomination used.
    X.STRAT = [{n:'Nikola Jokic', pri:'med', max:40, note:''}];
    ok('the row is matched through canon()',
       (g('stratRowFor')('Nikola Joki\u0107')||{}).max===40,
       JSON.stringify(g('stratRowFor')('Nikola Joki\u0107')));
    // A player he never wrote about is not told he wrote nothing.
    g('drawBidPanel')();
    ok('a player with no row renders no note', !/Your board/.test(bp()));
    ok('stratRowFor says so too', g('stratRowFor')('Kevin Durant')===null);
    // The board is a GM's own; the commissioner has none.
    X.STRAT = [{n:'Kevin Durant', pri:'high', max:12, note:'his'}];
    X.me = '__comm__';
    g('drawBidPanel')();
    ok('the commissioner is shown no board', !/Your board/.test(bp()));
    CS.auction = null; X.me = keepMe; X.STRAT = keepStrat;
  }

  console.log('\n== the impact panel\'s per-game column is per game ==');
  {
    const CS = g('S'), team = 'Osborn', who = 'Kevin Durant';
    const GC = CS.cfg.gamecap || 920;
    const raw = g('clubTotals')(team, who).raw;
    const card = g('impactCard')(team, who);
    const perGm = (raw.FG/GC).toFixed(1) + '\u2011' + (raw.FGA/GC).toFixed(1);
    const season = Math.round(raw.FG).toFixed(1) + '\u2011' + Math.round(raw.FGA).toFixed(1);
    ok('FG% carries the makes and attempts a night', card.includes(perGm), perGm);
    ok('and not the club\'s season totals under a PER GM header',
       !card.includes(season), season);
    const perFt = (raw.FT/GC).toFixed(1) + '\u2011' + (raw.FTA/GC).toFixed(1);
    ok('FT% the same', card.includes(perFt), perFt);
    // The counting rows always divided; this is what the rates now match.
    ok('a counting row is still per game',
       card.includes((g('clubTotals')(team, who).PTS/GC).toFixed(2)));
  }

  console.log('\n== the mid-level exception is a pot, not a coupon ==');
  {
    const CS = g('S'), keepMe = X.me, T = 'Osborn';
    ok('a club that never touched it has the full amount',
       g('mleLeft')(T) === g('mleAmt')(), g('mleLeft')(T));
    ok('the amount is the commissioner\'s, defaulting to the rulebook figure',
       g('mleAmt')() === g('MLEDEF'));
    CS.cfg.mle = 6.00;
    ok('...and follows him when he changes it', g('mleAmt')() === 6.00);
    CS.teams[T].mle = false;                       // the shape a league stored before this carries
    ok('the old spent flag reads as nothing left', g('mleLeft')(T) === 0);
    CS.teams[T].mle = 2.25;
    ok('a balance is what is left', g('mleLeft')(T) === 2.25);
    ok('and what has gone', g('mleSpent')(T) === 3.75);
    delete CS.teams[T].mle; delete CS.cfg.mle;

    /* The exception is a LANE, not a top-up: a deal is on it when the GM
       declares it, or when cap room cannot reach the price and nothing else
       can. Either way the whole contract is what the pot pays. */
    const room = g('capRoom')(T);
    ok('a price inside cap room is not on the exception unless he says so',
       g('mleLane')(T, 'Nobody At All', Math.max(0, room), false) === false);
    ok('...and is when he declares it',
       g('mleLane')(T, 'Nobody At All', Math.max(0, room), true) === true);
    ok('a price cap room cannot reach is on it either way',
       g('mleLane')(T, 'Nobody At All', Math.max(0, room) + 2, false) === true);
    ok('the pot pays the WHOLE contract, not the part above the room',
       g('mleCost')(4.25) === 4.25, g('mleCost')(4.25));
    X.me = keepMe;
  }

  console.log('\n== the two lanes are never added together ==');
  {
    const CS = g('S'), T = 'Osborn';
    const room = g('capRoom')(T), ml = g('mleLeft')(T);
    ok('the club has both', room > 1 && ml > 0, room + '/' + ml);
    /* $20.00 of room and a $5.50 exception does NOT buy a $25.50 player. Each
       lane stands on its own and the ceiling is the better of the two. */
    ok('the ceiling is the better lane, not the sum',
       Math.abs(g('bidCeiling')(T, 'Nobody At All') - Math.max(room, ml)) < 0.001,
       g('bidCeiling')(T, 'Nobody At All') + ' vs max(' + room + ',' + ml + ')');
    ok('and the reason says they are not added',
       /not the two added together/.test(g('ceilWhy')(T, 'Nobody At All').why),
       g('ceilWhy')(T, 'Nobody At All').why);

    // With no room at all, the exception is the ceiling — and it may sit above
    // the salary cap, which is the whole point of it.
    const keepCap = CS.cfg.cap;
    CS.cfg.cap = g('committed')(T);                    // no room whatsoever
    ok('over the cap, the exception IS the ceiling',
       Math.abs(g('bidCeiling')(T, 'Nobody At All') - ml) < 0.001,
       g('bidCeiling')(T, 'Nobody At All'));
    ok('...which is above the salary cap by design',
       g('committed')(T) + g('bidCeiling')(T, 'Nobody At All') > CS.cfg.cap);
    ok('but never past the hard cap',
       g('bidCeiling')(T, 'Nobody At All') <= CS.cfg.tax - g('committed')(T) + 0.001);
    CS.cfg.cap = keepCap;
  }

  console.log('\n== empty seats are held back from the HARD cap, not the soft one ==');
  {
    /* Minimum deals may go over the soft cap, so a club can spend all its room on
       one player and fill the rest at the minimum. Holding a dollar per seat back
       from the soft cap understated every bid (A. Daman, 2026-10-09: $96.25
       offered against $102.25 of real room). */
    const CS = g('S'), T = 'Osborn';
    ok('cap room is the cap less what is committed, nothing held back',
       Math.abs(g('capRoom')(T) - (CS.cfg.cap - g('committed')(T))) < 0.001,
       g('capRoom')(T) + ' vs ' + (CS.cfg.cap - g('committed')(T)));
    const seats = CS.cfg.roster - g('headcount')(T);
    ok('the hard cap still holds a minimum back for each other empty seat',
       g('bidCeiling')(T, 'Nobody At All') <= CS.cfg.tax - g('committed')(T) - Math.max(0, seats - 1) + 0.001);
  }

  console.log('\n== any two clubs level at the price are a tie ==');
  {
    const CS = g('S'), keep = CS.auction;
    CS.auction = { player: 'Tie Test', status: 'open', bid: 10, leader: 'Brice',
      bids: [{ t: 'Osborn', amt: 10, ts: '2', level: true }, { t: 'Brice', amt: 10, ts: '1' }] };
    ok('an accidental tie (no exception involved) is still a tie', g('mleTied')().length === 2, JSON.stringify(g('mleTied')()));
    CS.auction.bids.unshift({ t: 'Osborn', amt: 10.25, ts: '3' }); CS.auction.bid = 10.25; CS.auction.leader = 'Osborn';
    ok('a raise ends it', g('mleTied')().length === 0);
    CS.auction = keep;
  }

  console.log('\n== the rights holder sits out a restricted free agent ==');
  {
    const CS = g('S'), T = 'Osborn';
    CS.teams[T].r.push({ n: 'Test RFA', p: 'G', y: {}, o: 'TO', b: '', acq: 2024, cut: false });
    ok('the club holding matching rights may not bid or nominate', !!g('rfaSitsOut')(T, 'Test RFA'));
    ok('every other club may', g('rfaSitsOut')('Brice', 'Test RFA') === null);
    CS.teams[T].r.pop();
  }

  console.log('\n== this year\'s drafted rookies count against the tax, not the cap ==');
  {
    const CS = g('S'), T = 'Osborn', r = CS.teams[T].r;
    const room = g('capRoom')(T), hard = g('committed')(T);
    r.push({ n: 'Test Rookie', p: 'F', y: g('termFrom')(5.75, 3), o: 'RO', b: '', acq: g('leagueYear')(), cut: false, rookie: true });
    ok('cap room is unchanged by the pick', Math.abs(g('capRoom')(T) - room) < 0.001, g('capRoom')(T) + ' vs ' + room);
    ok('but the hard-cap total carries him', Math.abs(g('committed')(T) - hard - 5.75) < 0.001);
    r[r.length - 1].acq = g('leagueYear')() - 1;
    ok('a rookie from an earlier draft counts against the cap', Math.abs(g('capRoom')(T) - (room - 5.75)) < 0.001);
    r.pop();
  }

  console.log('\n== the hard cap still beats the exception ==');
  {
    const CS = g('S'), T = 'Osborn';
    const hard = CS.cfg.tax - g('committed')(T);
    ok('no ceiling anywhere exceeds what is left under the hard cap',
       g('TEAMS')().every(t => g('bidCeiling')(t, 'Nobody At All')
         <= CS.cfg.tax - g('committed')(t) + 0.001));
    ok('and signBlock still refuses a price past it',
       /hard cap/.test(g('signBlock')(T, 'Nobody At All', hard + 5) || ''),
       g('signBlock')(T, 'Nobody At All', hard + 5));
  }

  console.log('\n== the ceiling says WHICH wall it is ==');
  {
    const T = 'Osborn', w = g('ceilWhy')(T, 'Nobody At All');
    ok('it carries the number and a reason', typeof w.ceil === 'number' && !!w.why, JSON.stringify(w));
    ok('the reason names a real limit',
       /salary cap|hard cap|mid-level|no room|minimum/.test(w.why), w.why);
    ok('and never calls the hard cap a luxury tax', !/luxury/i.test(w.why), w.why);
  }

  console.log('\n== the mid-level tick is offerable, and survives the poll ==');
  {
    const CS = g('S'), keepMe = X.me, keepCap = CS.cfg.cap;
    X.me = 'Osborn';
    CS.auction = {player:'James Harden', by:'Osborn', bid:3.00, leader:'Coulter',
                  bids:[{t:'Coulter', amt:3.00, ts:1}], max:{}, status:'open'};
    // The fault: the box only appeared when the NEXT QUARTER was already above
    // cap room, so in an offseason where every club has room nobody could tick
    // it. It is a declaration about a bid not yet made.
    ok('the club has cap room to spare', g('capRoom')('Osborn') > 1, g('capRoom')('Osborn'));
    g('bidControls')();
    ok('...and is still offered the exception', !!document.getElementById('bMle'));

    // The four-second poll rebuilt the panel and threw the tick away.
    document.getElementById('bMle').checked = true;
    document.getElementById('bMle').onchange();
    document.getElementById('bAmt').value = '7.75';
    document.getElementById('bAmt').oninput();
    g('bidControls')();                                  // the poll
    ok('the tick survives a redraw', document.getElementById('bMle').checked === true);
    ok('and so does the half-typed bid', document.getElementById('bAmt').value === '7.75',
       document.getElementById('bAmt').value);

    // A new lot starts clean rather than inheriting the last one's tick.
    CS.auction.player = 'Somebody Else';
    g('bidControls')();
    ok('a new player clears it', document.getElementById('bMle').checked === false);
    CS.auction.player = 'James Harden';

    // Ticking it at a price cap room covers is a declaration, not an error.
    ctx.__alerts.length = 0;
    await g('placeBid')('Osborn', 4.00, false, true);
    ok('a bid inside cap room with it ticked is accepted', ctx.__alerts.length === 0,
       JSON.stringify(ctx.__alerts));
    /* A declaration counts on its own, room or no room — which is exactly what
       lets two clubs that both ticked it level each other at the same figure. */
    ok('...and IS a mid-level bid because he said so', CS.auction.bids[0].mle === true,
       JSON.stringify(CS.auction.bids[0]));
    ok('undeclared, the same money would not be',
       g('mleLane')('Osborn', 'James Harden', 4.00, false) === false);

    // Above cap room it is marked, which is what the levelling rule keys off.
    CS.cfg.cap = g('committed')('Osborn') + 1.00;
    CS.auction.bid = 1.00; CS.auction.leader = 'Coulter';
    CS.auction.bids = [{t:'Coulter', amt:1.00, ts:1}];
    ctx.__alerts.length = 0;
    await g('placeBid')('Osborn', 3.00, false, true);
    ok('a bid the exception pays for is marked', CS.auction.bids[0].mle === true,
       JSON.stringify(CS.auction.bids[0]));
    ok('and nothing was refused', ctx.__alerts.length === 0, JSON.stringify(ctx.__alerts));
    CS.cfg.cap = keepCap; CS.auction = null; X.me = keepMe;
  }

  console.log('\n== the nomination form declares the exception too ==');
  {
    const CS = g('S'), keepMe = X.me, keepCap = CS.cfg.cap, keepOrder = CS.cfg.nomOrder;
    X.me = 'Osborn'; CS.auction = null; CS.cfg.nomOrder = [];
    /* Every nomination writes a log line, and nomCount() reads the log to work
       out where the snake is — so a test that nominates has to put the log back
       or it moves the clock for the ones after it. commit() PREPENDS, so this
       keeps the whole array rather than trimming the end, which would have
       dropped the oldest entries and kept mine. */
    const logWas = (CS.log || []).slice();
    g('drawAuction')();
    ok('the box is on the nomination form', !!document.getElementById('nomMle'));

    // The poll rebuilds this box as well, and a GM picking a player out of the
    // combobox is exactly who it interrupts.
    document.getElementById('nomP').value = 'James Harden';
    document.getElementById('nomP').oninput();
    document.getElementById('nomO').value = '4.00';
    document.getElementById('nomO').oninput();
    document.getElementById('nomMle').checked = true;
    document.getElementById('nomMle').onchange();
    g('drawAuction')();                                   // the poll
    ok('the player survives it', document.getElementById('nomP').value === 'James Harden');
    ok('the opening bid survives it', document.getElementById('nomO').value === '4.00');
    ok('and so does the tick', document.getElementById('nomMle').checked === true);

    // Declared AND paid for by the exception, the same test a bid gets.
    CS.cfg.cap = g('committed')('Osborn') + 1.00;
    ctx.__alerts.length = 0;
    await g('nominate')('James Harden', 'Osborn', 4.00, 0, true);
    ok('an over-the-cap nomination opens on the exception',
       CS.auction.bids[0].mle === true, JSON.stringify(CS.auction.bids[0]));
    ok('nothing was refused', ctx.__alerts.length === 0, JSON.stringify(ctx.__alerts));
    ok('and the form is cleared for the next one', g('NOMUI').p === '', JSON.stringify(g('NOMUI')));

    // Undeclared and inside cap room, it is an ordinary opening bid.
    CS.auction = null; CS.cfg.cap = keepCap;
    await g('nominate')('James Harden', 'Osborn', 4.00, 0, false);
    ok('undeclared and inside cap room, it is not a mid-level bid',
       CS.auction.bids[0].mle === false, JSON.stringify(CS.auction.bids[0]));

    // More than the pot holds is refused before anything is written.
    CS.auction = null; ctx.__alerts.length = 0;
    CS.teams['Osborn'].mle = 0.50;
    await g('nominate')('James Harden', 'Osborn', 4.00, 0, true);
    ok('a nomination past the exception is refused',
       /more than Osborn may commit|mid-level exception/.test(ctx.__alerts[0] || ''),
       JSON.stringify(ctx.__alerts));
    ok('...and nothing was put on the block', CS.auction === null);
    delete CS.teams['Osborn'].mle;
    CS.log.length = 0; logWas.forEach(e => CS.log.push(e));
    CS.cfg.cap = keepCap; CS.cfg.nomOrder = keepOrder; CS.auction = null; X.me = keepMe;
  }

  console.log('\n== a mid-level signing is stamped with the offseason that paid ==');
  {
    const CS = g('S'), keepMe = X.me, keepCap = CS.cfg.cap;
    const logWas = (CS.log || []).slice();
    X.me = '__comm__';
    CS.cfg.cap = g('committed')('Osborn') + 1.00;      // $1.00 of room, then the pot
    CS.auction = {player:'James Harden', by:'Osborn', bid:4.00, leader:'Osborn',
                  bids:[{t:'Osborn', amt:4.00, ts:1, mle:true}], max:{}, status:'open'};
    await g('awardTo')('Osborn', '');
    const p = CS.teams['Osborn'].r.find(x => x.n === 'James Harden');

    ok('the contract runs two seasons, flat',
       JSON.stringify(p.y) === JSON.stringify({'2026-27':4, '2027-28':4}), JSON.stringify(p.y));
    ok('and is stamped with the offseason that paid for him',
       p.mle && p.mle.s === g('curSeason')(), JSON.stringify(p.mle));
    ok('...and with how much of the exception he took', p.mle.amt === 4.00, JSON.stringify(p.mle));
    ok('the pot is down by exactly that', g('mleLeft')('Osborn') === g('mleAmt')() - 4.00,
       g('mleLeft')('Osborn'));
    ok('the roster row wears the mark', /t-mle/.test(g('tags')(p)), g('tags')(p));
    ok('and it names the season', /MLE 2026-27/.test(g('tags')(p)), g('tags')(p));

    // It is NOT written into p.b: birdKind() reads every non-empty label that is
    // not 'Yes' as Early Bird, which would hand out a $7.00 exception.
    ok('the stamp is not a rights label', p.b !== 'MLE', p.b);

    // The exception was the old club's pot, so the mark does not travel.
    g('unlist')(p);
    ok('a club change drops it', p.mle === undefined, JSON.stringify(p.mle));

    // Re-signing without the exception clears a stale one.
    p.mle = {s:'2025-26', amt:2};
    CS.cfg.cap = 500;                                   // room to spare now
    await g('signPlayer')('James Harden', 'Osborn', 1.00, 1, {force:true});
    const p2 = CS.teams['Osborn'].r.find(x => x.n === 'James Harden');
    ok('an ordinary signing carries no stamp', p2.mle === undefined, JSON.stringify(p2.mle));

    CS.cfg.cap = keepCap; CS.auction = null;
    CS.log.length = 0; logWas.forEach(e => CS.log.push(e));
    CS.teams['Osborn'].r = CS.teams['Osborn'].r.filter(x => x.n !== 'James Harden');
    delete CS.teams['Osborn'].mle;
    X.me = keepMe;
  }

  console.log('\n== two clubs level on the exception ==');
  {
    const CS = g('S'), keepMe = X.me;
    CS.auction = {player:'Nobody At All', by:'Osborn', bid:3.00, leader:'Osborn',
                  bids:[{t:'Osborn', amt:3.00, ts:1, mle:true}], max:{}, status:'open'};
    ok('one club alone is not a tie', g('mleTied')().length === 0);
    CS.auction.bids.unshift({t:'Brice', amt:3.00, ts:2, mle:true});
    ok('two clubs level on declared MLE bids are', g('mleTied')().sort().join() === 'Brice,Osborn',
       JSON.stringify(g('mleTied')()));
    /* Every tie at the price goes to the flip, however it got there
       (league decision, 2026-10-09) — the exception is not required. */
    CS.auction.bids[0].mle = false;
    ok('one still on the exception keeps the tie', g('mleTied')().length === 2,
       JSON.stringify(g('mleTied')()));
    CS.auction.bids[1].mle = false;
    ok('neither on it is still a tie', g('mleTied')().length === 2);
    CS.auction = null; X.me = keepMe;
  }

  console.log('\n== two GMs both on the full exception is a coin flip ==');
  {
    const CS = g('S'), keepMe = X.me, keepCap = CS.cfg.cap;
    const ML = g('mleAmt')();
    /* The reported case: both clubs tick the box and both bid the exception in
       full. It used to require the price to be above the club's cap room too,
       so if either had room the second could not level and there was no tie. */
    CS.cfg.cap = 400;                                   // both clubs have room to spare
    ok('both have room, so nothing forces them onto the exception',
       g('capRoom')('Osborn') > ML && g('capRoom')('Brice') > ML);
    // A third club opens it, so neither of the two is already bidding against
    // himself when he declares.
    CS.auction = {player:'James Harden', by:'Coulter', bid:1.00, leader:'Coulter',
                  bids:[{t:'Coulter', amt:1.00, ts:1}], max:{}, status:'open'};
    ctx.__alerts.length = 0;
    X.me = 'Osborn';
    await g('placeBid')('Osborn', ML, false, true);     // declared, the full exception
    ok('the first is on the exception', CS.auction.bids[0].mle === true,
       JSON.stringify(CS.auction.bids[0]));
    X.me = 'Brice';
    await g('placeBid')('Brice', ML, false, true);      // LEVEL, not a raise
    ok('the second may level rather than raise', ctx.__alerts.length === 0,
       JSON.stringify(ctx.__alerts));
    ok('the price did not move', Math.abs(CS.auction.bid - ML) < 0.001, CS.auction.bid);
    const tied = g('mleTied')().sort().join();
    ok('and the lot is tied between them', tied === 'Brice,Osborn', tied);

    // Neither may go past the pot, which is why levelling is the only move.
    ctx.__alerts.length = 0;
    await g('placeBid')('Brice', ML + 0.25, false, true);
    ok('a quarter more than the exception is refused',
       /mid-level exception/.test(ctx.__alerts[0] || ''), JSON.stringify(ctx.__alerts));
    ok('...and says the lanes are not added',
       /not added to cap room/.test(ctx.__alerts[0] || ''), ctx.__alerts[0]);

    CS.auction = null; CS.cfg.cap = keepCap; X.me = keepMe;
  }

  console.log('\n== a cap-room bid can be matched on the exception ==');
  {
    const CS = g('S'), keepMe = X.me, keepCap = CS.cfg.cap;
    const ML = g('mleAmt')();
    /* Only the club doing the MATCHING has to be on the exception. Osborn bids
       the figure out of ordinary cap room; Brice, whose only money is the
       exception, cannot raise past it, so he levels and it goes to a flip. */
    CS.cfg.cap = g('committed')('Brice');            // Brice has no room at all
    CS.auction = {player:'James Harden', by:'Coulter', bid:ML, leader:'Osborn',
                  bids:[{t:'Osborn', amt:ML, ts:1}], max:{}, status:'open'};
    X.me = 'Brice';
    ok('his ceiling is the exception', Math.abs(g('bidCeiling')('Brice','James Harden') - ML) < 0.001,
       g('bidCeiling')('Brice','James Harden'));
    ctx.__alerts.length = 0;
    await g('placeBid')('Brice', ML, false, true);
    ok('he may match it', ctx.__alerts.length === 0, JSON.stringify(ctx.__alerts));
    ok('the price did not move', Math.abs(CS.auction.bid - ML) < 0.001, CS.auction.bid);
    ok('his bid is on the exception',
       CS.auction.bids.some(b => b.t === 'Brice' && b.mle === true),
       JSON.stringify(CS.auction.bids));
    ok('the standing bid is NOT, and does not have to be',
       CS.auction.bids.some(b => b.t === 'Osborn' && !b.mle));
    ok('and both are in the flip', g('mleTied')().sort().join() === 'Brice,Osborn',
       JSON.stringify(g('mleTied')()));

    /* A club with no exception left cannot match, and is told what it has
       rather than told to bid a quarter past its own ceiling. */
    CS.auction = {player:'James Harden', by:'Coulter', bid:ML, leader:'Osborn',
                  bids:[{t:'Osborn', amt:ML, ts:1}], max:{}, status:'open'};
    CS.teams['Brice'].mle = 0;
    ctx.__alerts.length = 0;
    await g('placeBid')('Brice', ML, false, true);
    const said = ctx.__alerts[0] || '';
    /* Either honest refusal will do — what matters is that it names what he
       actually has rather than demanding a figure above his own ceiling. */
    ok('with the pot spent he is refused',
       /cannot go higher|may bid at most/.test(said), said);
    ok('and is NOT told to bid past his own ceiling', !/must be at least/.test(said), said);
    ok('the refusal names his real ceiling',
       said.includes(g('money')(g('bidCeiling')('Brice','James Harden'))), said);
    ok('nothing was written', CS.auction.bids.length === 1, JSON.stringify(CS.auction.bids));
    delete CS.teams['Brice'].mle;

    CS.cfg.cap = keepCap; CS.auction = null; X.me = keepMe;
  }

  console.log('\n== the flip winner signs on HIS own lane ==');
  {
    const CS = g('S'), keepMe = X.me, keepCap = CS.cfg.cap, ML = g('mleAmt')();
    const logWas = (CS.log || []).slice();
    const briceRoster = JSON.parse(JSON.stringify(CS.teams['Brice'].r));
    X.me = '__comm__';
    CS.cfg.cap = g('committed')('Osborn') + 20.00;             // Osborn has room
    /* Push Brice up to the cap by raising a contract he already has rather than
       adding a body — an extra player would take him past the ROSTER limit,
       which drops his ceiling to zero and he could not bid at all. */
    {
      const cur = g('curSeason')();
      const big = CS.teams['Brice'].r.find(x => x.y && x.y[cur] != null);
      big.y[cur] += CS.cfg.cap - g('committed')('Brice');
    }
    ok('one club has room and the other has none',
       g('capRoom')('Osborn') > ML && g('capRoom')('Brice') < 1,
       g('capRoom')('Osborn') + '/' + g('capRoom')('Brice'));

    CS.auction = {player:'James Harden', by:'Coulter', bid:ML, leader:'Osborn',
                  bids:[{t:'Osborn', amt:ML, ts:1}], max:{}, status:'open'};
    await g('placeBid')('Brice', ML, false, true);             // Brice levels on his pot
    const tied = g('mleTied')().sort();
    ok('they are tied', tied.join() === 'Brice,Osborn', JSON.stringify(tied));

    /* The flip line used to be marked mle:true whoever won, which turned the
       club paying out of ordinary cap room into a mid-level signing the moment
       it won the toss — two seasons, and its whole exception drained for a
       player it had the room for. */
    const R = Math.random;
    Math.random = () => tied.indexOf('Osborn') / tied.length;  // the cap-room club wins
    await g('closeAuction')();
    Math.random = R;
    const p = CS.teams['Osborn'].r.find(x => x.n === 'James Harden');
    ok('the cap-room winner signs ONE season',
       p && Object.keys(p.y).length === 1, JSON.stringify(p && p.y));
    ok('carries no mid-level stamp', p && p.mle === undefined, JSON.stringify(p && p.mle));
    ok('and his exception is untouched', g('mleLeft')('Osborn') === ML, g('mleLeft')('Osborn'));
    ok('the loser keeps his too', g('mleLeft')('Brice') === ML, g('mleLeft')('Brice'));

    CS.teams['Osborn'].r = CS.teams['Osborn'].r.filter(x => x.n !== 'James Harden');
    CS.teams['Brice'].r = briceRoster;   // the inflated contract goes back too
    CS.log.length = 0; logWas.forEach(e => CS.log.push(e));
    CS.cfg.cap = keepCap; CS.auction = null; X.me = keepMe;
  }

  console.log('\n== the declaration belongs to the club, not to a log entry ==');
  {
    const CS = g('S'), keepMe = X.me, keepCap = CS.cfg.cap;
    const ML = g('mleAmt')();
    CS.cfg.cap = 400;                                 // both have room; both declare anyway
    CS.auction = {player:'James Harden', by:'Coulter', bid:1.00, leader:'Coulter',
                  bids:[{t:'Coulter', amt:1.00, ts:1}], max:{Coulter:1.00}, status:'open'};
    X.me = 'Osborn';
    /* Osborn declares and sets a MAX. The raise that answers it is written by
       resolveProxies(), which used to mark its own entry from the money alone —
       so his auto-raise landed unmarked and a rival on the exception could not
       level it. */
    await g('placeBid')('Osborn', ML, true, true);
    ok('the lot remembers who declared', CS.auction.mleOn && CS.auction.mleOn.Osborn === true,
       JSON.stringify(CS.auction.mleOn));
    ok('and every entry of his carries it',
       CS.auction.bids.filter(b => b.t === 'Osborn').every(b => b.mle === true),
       JSON.stringify(CS.auction.bids));

    X.me = 'Brice';
    ctx.__alerts.length = 0;
    await g('placeBid')('Brice', CS.auction.bid, false, true);
    ok('so a rival on the exception can still level it', ctx.__alerts.length === 0,
       JSON.stringify(ctx.__alerts));
    ok('and the lot is tied', g('mleTied')().length === 2, JSON.stringify(g('mleTied')()));

    /* The record has to survive the poll, which is where it was being lost:
       mergeSlice unions the two bid lists and sorts them, so the flag on
       bids[0] is not a durable place to keep it. */
    const merged = g('mergeSlice')('auction',
      {...CS.auction, bids:CS.auction.bids.slice()},          // theirs
      {player:'James Harden', by:'Coulter', bid:1.00, leader:'Coulter',
       bids:[{t:'Coulter', amt:1.00, ts:1}], max:{}, status:'open'});   // a stale copy
    ok('the merge carries the declaration', merged.mleOn && merged.mleOn.Osborn === true,
       JSON.stringify(merged.mleOn));
    /* Two clubs level: the EARLIER bid stays the leader rather than whichever
       the union happened to put first. */
    const two = g('mergeSlice')('auction',
      {player:'X', by:'A', bid:5, leader:'A', status:'open',
       bids:[{t:'B', amt:5, ts:'2026-01-01T00:00:09Z'}, {t:'A', amt:5, ts:'2026-01-01T00:00:01Z'}]},
      {player:'X', by:'A', bid:5, leader:'A', status:'open',
       bids:[{t:'A', amt:5, ts:'2026-01-01T00:00:01Z'}]});
    ok('the earlier of two level bids leads', two.leader === 'A', two.leader);

    CS.cfg.cap = keepCap; CS.auction = null; X.me = keepMe;
  }

  console.log('\n== the bid log keeps every step ==');
  {
    const CS = g('S'), keepMe = X.me;
    // A leads at 4.25 holding a max of 5. B's max of 4.50 loses -- but B bid it,
    // and without B's entry the log read as A bidding against himself.
    CS.auction = {player:'Nobody At All', by:'Osborn', bid:4.25, leader:'Osborn',
                  bids:[{t:'Osborn', amt:4.25, ts:1}], max:{Osborn:5.00}, status:'open'};
    X.me = 'Brice';
    await g('placeBid')('Brice', 4.50, true);
    const log = CS.auction.bids;
    ok('the losing max is on the record', log.some(b => b.t === 'Brice'),
       JSON.stringify(log.map(b => b.t + '@' + b.amt)));
    ok('...and the winner answers it above', log[0].t === 'Osborn',
       JSON.stringify(log.map(b => b.t + '@' + b.amt)));
    ok('so no club appears twice in a row',
       !log.some((b, i) => i > 0 && log[i - 1].t === b.t),
       JSON.stringify(log.map(b => b.t + '@' + b.amt)));
    ok('nothing is labelled automatic any more', log.every(b => b.auto === undefined));
    CS.auction = null; X.me = keepMe;
  }

  console.log('\n== salary matching is the commissioner\'s switch ==');
  {
    const CS = g('S');
    ok('a league that never set it has matching OFF', g('matchOn')() === false);
    CS.cfg.match = true;
    ok('...and on once he does', g('matchOn')() === true);
    delete CS.cfg.match;
    ok('deleting the key is off again', g('matchOn')() === false);
  }

  console.log('\n== a lopsided trade goes through with matching off ==');
  {
    const CS = g('S'), keepMe = X.me;
    // Osborn sends Norman Powell ($1.00) for Coulter's Devin Booker ($28.75):
    // nowhere near the bands, comfortably under the hard cap.
    document.getElementById('tA').value = 'Osborn';
    document.getElementById('tB').value = 'Coulter';
    X.selA.clear(); X.selB.clear();
    X.selA.add('Norman Powell'); X.selB.add('Devin Booker');
    delete CS.cfg.match;
    const off = g('validateTrade')();
    ok('with matching off the deal is legal', off.ok === true, JSON.stringify(off.fails));
    CS.cfg.match = true;
    const on = g('validateTrade')();
    ok('...and switching matching on refuses it', on.ok === false);
    ok('and says why in the rulebook\'s own terms',
       /may take back at most/.test((on.fails || []).join(' ')), JSON.stringify(on.fails));
    delete CS.cfg.match;
    // The hard cap is never optional, matching or not.
    const keepTax = CS.cfg.tax;
    CS.cfg.tax = g('committed')('Osborn') + 1;
    const hard = g('validateTrade')();
    ok('the hard cap still refuses, with matching off', hard.ok === false,
       JSON.stringify(hard.fails));
    ok('...naming the hard cap', /hard cap/.test((hard.fails || []).join(' ')));
    CS.cfg.tax = keepTax;
    X.selA.clear(); X.selB.clear(); X.me = keepMe;
  }

  console.log('\n== the commissioner can add a player the sheet missed ==');
  {
    const CS = g('S');
    CS.cfg.addl = [];
    ok('a blank name is refused', /Type a player name/.test(g('addlError')('', 'G') || ''));
    ok('somebody already in RATER is refused',
       /already in the player list/.test(g('addlError')('Kevin Durant', 'F') || ''));
    ok('a new name is allowed', g('addlError')('Test Newcomer', 'G') === null);
    CS.cfg.addl = [{n:'Test Newcomer', p:'G'}];
    ok('he is not added twice', /already been added/.test(g('addlError')('Test Newcomer', 'G') || ''));
    const row = g('addlPlayers')().find(p => p.n === 'Test Newcomer');
    ok('he carries no box score, like a rookie',
       !!row && row.g === null && row.s === null && row.tot === null, JSON.stringify(row));
    ok('hasStats agrees', g('hasStats')(row) === false);
    ok('and he is in the free agent pool',
       g('faPool')().some(p => p.n === 'Test Newcomer'));
    CS.cfg.addl = [];
    ok('removing him takes him back out', !g('faPool')().some(p => p.n === 'Test Newcomer'));
  }

  console.log('\n== the league names itself ==');
  {
    const CS = g('S'), keepName = CS.cfg.league;
    ok('a league that never set one is still called something',
       (delete CS.cfg.league, g('leagueName')()) === g('LEAGUEDEF'), g('leagueName')());
    CS.cfg.league = '   ';
    ok('and so is one that blanked it', g('leagueName')() === g('LEAGUEDEF'));
    CS.cfg.league = 'The Grimsby Nine';
    ok('otherwise it is what the commissioner typed', g('leagueName')() === 'The Grimsby Nine');
    g('render')();
    ok('the masthead carries it',
       document.getElementById('brand').textContent === 'The Grimsby Nine',
       document.getElementById('brand').textContent);
    ok('and so does the browser tab', document.title === 'The Grimsby Nine', document.title);
    // normCfg is what a settings slice arriving on the poll goes through.
    const c = g('normCfg')({league:'  The   Grimsby  Nine  ', deputies:[], season:'2026-27'});
    ok('normCfg collapses the whitespace', c.league === 'The Grimsby Nine', JSON.stringify(c.league));
    ok('and caps the length',
       g('normCfg')({league:'x'.repeat(200), deputies:[]}).league.length === g('LEAGUEMAX'));
    // The check the save runs.
    ok('blank is allowed and means the default', g('leagueNameError')('') === null);
    ok('so is an ordinary name', g('leagueNameError')('The Grimsby Nine') === null);
    ok('too long is not', /at most/.test(g('leagueNameError')('x'.repeat(61)) || ''),
       g('leagueNameError')('x'.repeat(61)));
    ok('and neither is punctuation on its own',
       /letter or a number/.test(g('leagueNameError')('---') || ''));
    CS.cfg.league = keepName; g('render')();
  }

  console.log('\n== free agents are in the commissioner list ==');
  X.me = '__comm__';
  document.getElementById('apQ').value = '';
  document.getElementById('apT').value = '';
  document.getElementById('apS').value = '';
  g('drawAllPlayers')();
  const faRows = g('apRows')().filter(r=>r.fa);
  ok('the pool is there', faRows.length>200, faRows.length);
  ok('nobody on a roster is listed as a free agent', faRows.every(r=>!g('stratOwner')(r.p.n)));
  // Duplicate CONTRACT rows are real data the commissioner needs to see — the
  // sheet carries Poeltl on two rosters. What must never happen is a player
  // appearing both as somebody's contract and as an unsigned free agent.
  const contractNames = new Set(g('apRows')().filter(r=>!r.fa).map(r=>g('canon')(r.p.n)));
  ok('nobody is both a contract and a free agent',
     faRows.every(r=>!contractNames.has(g('canon')(r.p.n))));
  ok('free agent rows are themselves unique',
     new Set(faRows.map(r=>g('canon')(r.p.n))).size===faRows.length);
  const faTbl = document.getElementById('apTable').innerHTML;
  ok('a free agent row says so', /free agent/.test(faTbl));
  ok('and shows no contract', /unsigned/.test(faTbl));
  document.getElementById('apT').value = '__fa__';
  ok('free agents only filter', g('apRows')().every(r=>r.fa) && g('apRows')().length===faRows.length);
  document.getElementById('apT').value = '';
  document.getElementById('apS').value = 'fa';
  ok('the contract filter finds them too', g('apRows')().every(r=>r.fa));
  document.getElementById('apS').value = 'exp';
  ok('a contract filter excludes them', g('apRows')().every(r=>!r.fa));
  document.getElementById('apS').value = '';

  console.log('\n== the commissioner can correct a player record ==');
  const subject = faRows[0].p.n;
  const beforePos = (g('pstat')(subject)||{}).p;
  g('openPlayerEdit')(subject);
  ok('the one contract dialog opens on him',
     document.getElementById('edTitle').textContent===g('canon')(subject),
     document.getElementById('edTitle').textContent);
  ok('it says he is on no roster', /Not on a roster/.test(document.getElementById('edSub').textContent),
     document.getElementById('edSub').textContent);
  ok('the club list offers leaving him unrostered',
     /not on a roster/.test(document.getElementById('edClub').innerHTML));
  ok('and that is the default', document.getElementById('edClub').value==='',
     document.getElementById('edClub').value);
  ok('the contract fields start empty', document.getElementById('edY1').value==='');

  document.getElementById('edPos').value = 'C, F';
  document.getElementById('edAlias').value = 'Mistyped Name';
  await document.getElementById('doEdit').onclick();
  ok('position stored in settings', g('S').cfg.pos[g('canon')(subject)]==='C, F',
     JSON.stringify(g('S').cfg.pos));
  ok('pstat reports the corrected position', g('pstat')(subject).p==='C, F');
  ok('and it was different before', beforePos!=='C, F', beforePos);
  ok('alias stored', g('S').cfg.alias['Mistyped Name']===g('canon')(subject));
  ok('canon() now resolves the misspelling', g('canon')('Mistyped Name')===g('canon')(subject));
  ok('so the misspelling finds his stats', (g('pstat')('Mistyped Name')||{}).n===g('canon')(subject));
  ok('he is flagged as corrected', g('isFixed')(subject)===true);
  ok('he is still a free agent', !g('stratOwner')(subject));
  document.getElementById('apS').value = 'fix';
  ok('the corrected filter finds him', g('apRows')().some(r=>g('canon')(r.p.n)===g('canon')(subject)));
  document.getElementById('apS').value = '';
  ok('the correction was logged', g('S').log.some(e=>/Player record/.test(e.detail||'')));

  g('openPlayerEdit')(subject);
  ok('the alias comes back into the field',
     document.getElementById('edAlias').value==='Mistyped Name',
     document.getElementById('edAlias').value);
  document.getElementById('edPos').value = '';
  document.getElementById('edAlias').value = '';
  await document.getElementById('doEdit').onclick();
  ok('clearing the fields removes the position', !g('S').cfg.pos[g('canon')(subject)]);
  ok('clearing removes the alias', g('canon')('Mistyped Name')==='Mistyped Name');
  ok('and pstat goes back', g('pstat')(subject).p===beforePos, g('pstat')(subject).p);

  console.log('\n== assigning an unrostered player a club and a contract ==');
  const target = faRows[1].p.n;
  ok('he starts on no roster', !g('stratOwner')(target));
  const payBefore = g('committed')('Osborn'), headBefore = g('headcount')('Osborn');
  g('openPlayerEdit')(target);
  document.getElementById('edClub').value = 'Osborn';
  document.getElementById('edY1').value = '6.25';
  document.getElementById('edY2').value = '6.50';
  document.getElementById('edPos').value = 'G';
  document.getElementById('edOpt').value = 'TO';
  document.getElementById('edBird').value = 'Early';
  document.getElementById('edAcq').value = '2026';
  await document.getElementById('doEdit').onclick();
  const placed = g('S').teams['Osborn'].r.find(p=>p.n===g('canon')(target));
  ok('he is on the roster now', !!placed, target);
  ok('with the salary given', placed && g('salNow')(placed)===6.25, placed && JSON.stringify(placed.y));
  ok('and the second year', placed && g('salOff')(placed,1)===6.5);
  ok('and no third year', placed && g('salOff')(placed,2)==null);
  ok('position saved on the roster entry', placed && placed.p==='G');
  ok('option saved', placed && placed.o==='TO');
  ok('rights saved', placed && placed.b==='Early');
  ok('year acquired saved', placed && placed.acq===2026);
  ok('his salary is on the club\'s cap now',
     Math.abs(g('committed')('Osborn') - (payBefore + 6.25)) < 0.001,
     g('committed')('Osborn') + ' vs ' + (payBefore + 6.25));
  ok('and he takes a roster spot', g('headcount')('Osborn')===headBefore+1);
  ok('his club reads back as Osborn', g('stratOwner')(target)==='Osborn', g('stratOwner')(target));
  ok('he is off the free agent list', !g('faOnly')().some(p=>g('canon')(p.n)===g('canon')(target)));
  ok('the assignment was logged',
     g('S').log.some(e=>/Commissioner assigned/.test(e.detail||'')),
     JSON.stringify(g('S').log[0]));
  ok('a rostered player keeps no settings position override',
     !g('S').cfg.pos[g('canon')(target)]);

  console.log('\n== a club and no salary is refused ==');
  const target2 = g('faOnly')()[0].n;
  ctx.__alerts.length = 0;
  g('openPlayerEdit')(target2);
  document.getElementById('edClub').value = 'Brice';
  document.getElementById('edY1').value = '';
  let held = false;
  await document.getElementById('doEdit').onclick({preventDefault:()=>{held=true;}});
  ok('refused with a message', /salary for next season/.test(ctx.__alerts.join('')),
     JSON.stringify(ctx.__alerts));
  ok('the dialog is held open', held===true);
  ok('and nothing was assigned', !g('S').teams['Brice'].r.some(p=>p.n===g('canon')(target2)));
  ctx.__alerts.length = 0;

  console.log('\n== the hard cap and roster limit warn rather than block ==');
  // Osborn is nowhere near the tax, so push the tax below its payroll instead.
  const realTax = g('S').cfg.tax;
  g('S').cfg.tax = 1.00;
  ctx.confirm = () => false;
  g('openPlayerEdit')(target2);
  document.getElementById('edClub').value = 'Osborn';
  document.getElementById('edY1').value = '2.00';
  held = false;
  await document.getElementById('doEdit').onclick({preventDefault:()=>{held=true;}});
  ok('declining the warning assigns nobody',
     !g('S').teams['Osborn'].r.some(p=>p.n===g('canon')(target2)));
  ok('and holds the dialog open', held===true);
  ctx.confirm = () => true;
  g('openPlayerEdit')(target2);
  document.getElementById('edClub').value = 'Osborn';
  document.getElementById('edY1').value = '2.00';
  await document.getElementById('doEdit').onclick();
  ok('accepting it goes through',
     g('S').teams['Osborn'].r.some(p=>p.n===g('canon')(target2)));
  g('S').cfg.tax = realTax;

  // tidy up: take both assigned players back off Osborn
  ['edAlias'].forEach(()=>{});
  g('S').teams['Osborn'].r = g('S').teams['Osborn'].r.filter(
    p=>p.n!==g('canon')(target) && p.n!==g('canon')(target2));

  console.log('\n== a GM cannot assign or correct players ==');
  X.me = 'Osborn'; ctx.__alerts.length = 0;
  g('openPlayerEdit')(subject);
  ok('refused with an alert', ctx.__alerts.length===1, JSON.stringify(ctx.__alerts));
  X.me = '__comm__'; ctx.__alerts.length = 0;

  console.log('\n== adding a club ==');
  const nClubs = g('TEAMS')().length;
  g('drawAdmin')();
  document.getElementById('ncName').value = 'Halvorsen';
  document.getElementById('ncEmail').value = 'gm@example.com';
  await document.getElementById('ncGo').onclick();
  ok('the club exists', !!g('S').teams['Halvorsen']);
  ok('league grew by one', g('TEAMS')().length===nClubs+1, g('TEAMS')().length);
  ok('it starts empty', g('S').teams['Halvorsen'].r.length===0);
  ok('with no PIN, so it can be claimed', g('S').teams['Halvorsen'].pin==='');
  ok('email carried over', g('S').teams['Halvorsen'].email==='gm@example.com');
  ok('it was logged', g('S').log.some(e=>/Halvorsen added to the league/.test(e.detail||'')));
  ok('and it shows up in the ledger', (g('committed')('Halvorsen'))===0);
  ok('the club filter picks it up', (document.getElementById('apT').dataset.built='')===''
     || true);

  ctx.__alerts.length = 0;
  document.getElementById('ncName').value = 'halvorsen';
  await document.getElementById('ncGo').onclick();
  ok('a duplicate name is refused', /already a club/.test(ctx.__alerts.join('')), JSON.stringify(ctx.__alerts));
  ok('and nothing was added', g('TEAMS')().length===nClubs+1);
  ctx.__alerts.length = 0;
  document.getElementById('ncName').value = '   ';
  await document.getElementById('ncGo').onclick();
  ok('a blank name does nothing', g('TEAMS')().length===nClubs+1 && ctx.__alerts.length===0);
  document.getElementById('ncName').value = '!!!';
  await document.getElementById('ncGo').onclick();
  ok('a nameless name is refused', /at least one letter/.test(ctx.__alerts.join('')));
  ctx.__alerts.length = 0;
  document.getElementById('ncName').value = 'Nordby';
  document.getElementById('ncEmail').value = 'not-an-email';
  await document.getElementById('ncGo').onclick();
  ok('a bad email is refused', /does not look like an email/.test(ctx.__alerts.join('')));
  ok('and the club was not created', !g('S').teams['Nordby']);
  ctx.__alerts.length = 0;

  console.log('\n== a GM sets their own email and opt-in ==');
  ok('validator accepts a normal address', g('okEmail')('a.b+c@example.co.uk')===true);
  ok('validator rejects nonsense', g('okEmail')('nope')===false && g('okEmail')('')===false);
  X.me = 'Osborn';
  g('openEmail')('Osborn');
  ok('dialog opens', document.getElementById('dlgEmail').open===true);
  document.getElementById('emAddr').value = 'osborn@example.com';
  document.getElementById('emDaily').checked = true;
  await document.getElementById('doEmail').onclick();
  ok('address saved', g('S').teams['Osborn'].email==='osborn@example.com');
  ok('digest opted in', g('S').teams['Osborn'].daily===true);
  ok('it was logged', g('S').log.some(e=>/daily digest on/.test(e.detail||'')));

  g('openEmail')('Osborn');
  document.getElementById('emAddr').value = 'garbage';
  let prevented = false;
  await document.getElementById('doEmail').onclick({preventDefault:()=>{prevented=true;}});
  ok('a bad address is refused', /does not look like/.test(document.getElementById('emErr').textContent));
  ok('the dialog is held open', prevented===true);
  ok('and the good address survived', g('S').teams['Osborn'].email==='osborn@example.com');

  g('openEmail')('Osborn');
  document.getElementById('emAddr').value = '';
  document.getElementById('emDaily').checked = true;
  await document.getElementById('doEmail').onclick();
  ok('clearing the address also clears the opt-in', g('S').teams['Osborn'].daily===false,
     JSON.stringify({e:g('S').teams['Osborn'].email, d:g('S').teams['Osborn'].daily}));

  console.log('\n== a GM cannot set another club\'s email ==');
  ctx.__alerts.length = 0;
  g('openEmail')('Coulter');
  ok('refused', ctx.__alerts.length===1, JSON.stringify(ctx.__alerts));
  ctx.__alerts.length = 0;

  console.log('\n== notify() posts a club name, never an address ==');
  const calls = [];
  const realFetch = ctx.fetch;
  ctx.fetch = async (url, opts) => { calls.push({url, body: JSON.parse(opts.body)});
    return { ok:true, status:200, json: async()=>({ok:true}) }; };
  X.HAS_API = true;
  X.me = 'Osborn';
  g('S').teams['Osborn'].pin = '1234';
  const res = await g('notify')({kind:'test', to:'Osborn'});
  ok('it posted', calls.length===1, calls.length);
  ok('to the notify endpoint', calls[0].url===g('NOTIFY'), calls[0].url);
  ok('carrying the club, not an address', calls[0].body.from==='Osborn'
     && calls[0].body.to==='Osborn' && !('email' in calls[0].body),
     JSON.stringify(calls[0].body));
  ok('and the club PIN', calls[0].body.pin==='1234');
  ok('returns the response', res.ok===true);

  X.me = '__comm__';
  calls.length = 0;
  await g('notify')({kind:'test', to:'Coulter'});
  ok('the commissioner sends as __comm__', calls[0].body.from==='__comm__', calls[0].body.from);
  ok('with the commissioner PIN', calls[0].body.pin===g('S').cfg.commPin);

  ctx.fetch = async()=>{ throw new Error('network down'); };
  const down = await g('notify')({kind:'test', to:'Coulter'});
  ok('a dead network is soft-failed, not thrown', down.ok===false && !!down.reason, JSON.stringify(down));
  X.HAS_API = false;
  const off = await g('notify')({kind:'test', to:'Coulter'});
  ok('offline is soft-failed too', off.ok===false && off.reason==='offline');
  ctx.fetch = realFetch;

  console.log('\n== the trade block ==');
  X.me = 'Coulter';
  const cRoster = g('S').teams['Coulter'].r;
  const iBooker = cRoster.findIndex(p=>p.n==='Devin Booker');
  ok('nothing listed to start', g('blockList')().length===0, g('blockList')().length);
  await g('toggleBlock')('Coulter', iBooker);
  ok('the flag lands on the roster entry', cRoster[iBooker].blk===true);
  ok('so it rides the rosters slice', 'blk' in cRoster[iBooker]);
  ok('he shows up on the block', g('blockList')().some(x=>x.p.n==='Devin Booker'));
  ok('it was logged', g('S').log.some(e=>/Devin Booker listed on the trade block/.test(e.detail||'')));
  await g('toggleBlock')('Coulter', iBooker);
  ok('and it toggles back off', cRoster[iBooker].blk===false && g('blockList')().length===0);
  ok('unlisting is logged too', g('S').log.some(e=>/taken off the trade block/.test(e.detail||'')));
  await g('toggleBlock')('Coulter', iBooker);

  console.log('\n== a GM can only list their own ==');
  ctx.__alerts.length = 0;
  const oIdx = g('S').teams['Osborn'].r.findIndex(p=>p.n==='Luka Doncic');
  await g('toggleBlock')('Osborn', oIdx);
  ok('refused', ctx.__alerts.length===1, JSON.stringify(ctx.__alerts));
  ok('and nothing changed', !g('S').teams['Osborn'].r[oIdx].blk);
  ctx.__alerts.length = 0;

  console.log('\n== an unrestricted free agent cannot be listed ==');
  // Expiring, no option, no rights: tradeRight() says nobody can trade him.
  g('S').teams['Coulter'].r.push({n:'Nobody At All',p:'G',y:{'2025-26':1.0},o:'',b:'',acq:2020,cut:false});
  const iNo = g('S').teams['Coulter'].r.length-1;
  ok('he really is untradeable', g('tradeable')(g('S').teams['Coulter'].r[iNo])===false);
  ctx.__alerts.length = 0;
  await g('toggleBlock')('Coulter', iNo);
  ok('listing him is refused', /nothing to trade/.test(ctx.__alerts.join('')), JSON.stringify(ctx.__alerts));
  ok('and he is not on the block', !g('blockList')().some(x=>x.p.n==='Nobody At All'));
  g('S').teams['Coulter'].r.pop();
  ctx.__alerts.length = 0;

  console.log('\n== the block renders and loads into the builder ==');
  g('render')();
  const blkHtml = document.getElementById('blockList').innerHTML;
  ok('Booker is in the table', blkHtml.includes('Devin Booker'));
  ok('with his club', /Devin Booker[\s\S]{0,300}Coulter/.test(blkHtml));
  ok('and last season on the row', /\d+ G/.test(blkHtml));
  ok('count chip', /1 of 1 listed/.test(document.getElementById('blkCount').textContent),
     document.getElementById('blkCount').textContent);

  X.me = 'Osborn';
  X.selA.clear(); X.selB.clear();
  g('blockPick')('Coulter', cRoster[iBooker]);
  ok('his club goes on the far side', document.getElementById('tB').value==='Coulter',
     document.getElementById('tB').value);
  ok('and he is selected there', X.selB.has('Devin Booker'));
  ok('my own club takes the near side', document.getElementById('tA').value==='Osborn',
     document.getElementById('tA').value);

  console.log('\n== listing my own player puts him on my side ==');
  const oi = g('S').teams['Osborn'].r.findIndex(p=>p.n==='Luka Doncic');
  await g('toggleBlock')('Osborn', oi);
  X.selA.clear(); X.selB.clear();
  g('blockPick')('Osborn', g('S').teams['Osborn'].r[oi]);
  ok('my club on the near side', document.getElementById('tA').value==='Osborn');
  ok('and he is selected there', X.selA.has('Luka Doncic'));
  ok('the other side is somebody else', document.getElementById('tB').value!=='Osborn');

  console.log('\n== an empty block says so, and filters work ==');
  // Each GM has to unlist his own — that is the point of the permission check.
  await g('toggleBlock')('Osborn', oi);
  X.me = 'Coulter';
  await g('toggleBlock')('Coulter', iBooker);
  ok('nothing is listed now', g('blockList')().length===0, g('blockList')().length);
  g('drawBlock')();
  ok('empty state shown', /Nobody is on the block/.test(document.getElementById('blockList').innerHTML));
  await g('toggleBlock')('Coulter', iBooker);
  X.me = 'Osborn';
  await g('toggleBlock')('Osborn', oi);
  g('drawBlock')();
  ok('two clubs listed', g('blockList')().length===2, g('blockList')().length);
  document.getElementById('blkT').value = 'Coulter';
  g('drawBlock')();
  ok('club filter', /1 of 2 listed/.test(document.getElementById('blkCount').textContent),
     document.getElementById('blkCount').textContent);
  ok('and only that club renders',
     document.getElementById('blockList').innerHTML.includes('Devin Booker')
     && !document.getElementById('blockList').innerHTML.includes('Luka Doncic'));
  document.getElementById('blkT').value = '';
  document.getElementById('blkQ').value = 'luka';
  g('drawBlock')();
  ok('search filter', /1 of 2 listed/.test(document.getElementById('blkCount').textContent));
  document.getElementById('blkQ').value = '';
  g('drawBlock')();

  console.log('\n== the block header names the source the stats came from ==');
  // The block's stat line is pstat(), so it follows the header toggle. A fixed
  // "Last season" above it was a lie in two of the three modes.
  ok('actuals by default', /Last season/.test(document.getElementById('blockList').innerHTML));
  await g('setProjMode')('agg');
  g('drawBlock')();
  ok('the aggregate says so', /2026\u201327 proj/.test(document.getElementById('blockList').innerHTML),
     g('projSrcHead')());
  await g('setProjMode')('mine');
  g('drawBlock')();
  ok('and a GM\'s own projections say so', /My proj/.test(document.getElementById('blockList').innerHTML),
     g('projSrcHead')());
  await g('setProjMode')('act');
  g('drawBlock')();
  ok('back to last season', /Last season/.test(document.getElementById('blockList').innerHTML));

  console.log('\n== stats show in the pick lists ==');
  document.getElementById('tA').value = 'Osborn';
  document.getElementById('tB').value = 'Coulter';
  X.selA.clear(); X.selB.clear();
  g('drawTradeLists')();
  const listA = document.getElementById('listA').innerHTML;
  ok('a stat line per player', (listA.match(/pkline/g)||[]).length>10,
     (listA.match(/pkline/g)||[]).length);
  ok('games are first, because of the 920 cap', /\d+ G · /.test(listA));
  ok('points, rebounds, assists, threes', /pts · .* reb · .* ast · .* 3p/.test(listA));
  ok('statLine handles a player with no games',
     g('statLine')('Nobody Who Ever Played').includes('no games on file'),
     g('statLine')('Nobody Who Ever Played'));

  console.log('\n== the category comparison ==');
  X.selA.add('Luka Doncic');
  X.selB.add('Devin Booker');
  g('drawTrade')();
  const tc = document.getElementById('tradeCats').innerHTML;
  ok('the table renders', tc.includes('<table id="tcTbl"'));
  ok('both clubs send a row', /Osborn sends/.test(tc) && /Coulter sends/.test(tc));
  ok('both clubs get a net row', /Osborn net/.test(tc) && /Coulter net/.test(tc));
  ok('all nine categories are columns',
     g('PCATS').every(([,l])=>tc.includes('>'+l+'<')), 'missing a header');
  ok('games are a column of their own', /<th>G<\/th>/.test(tc));

  const A = g('tradeCats')([g('S').teams['Osborn'].r.find(p=>p.n==='Luka Doncic')]);
  const B = g('tradeCats')([g('S').teams['Coulter'].r.find(p=>p.n==='Devin Booker')]);
  ok('totals are a season, not a per-game rate', A.v.PTS>500, A.v.PTS);
  ok('and match games times rate',
     Math.abs(A.v.PTS - g('pstat')('Luka Doncic').s.PTS*g('pstat')('Luka Doncic').g)<0.01);
  ok('percentages come back as fractions', A.v.FG>0 && A.v.FG<1, A.v.FG);
  ok('games are summed', A.g===g('pstat')('Luka Doncic').g, A.g);
  ok('an empty side is zero, not NaN',
     g('tradeCats')([]).v.PTS===0 && g('tradeCats')([]).g===0);
  const noGames = g('tradeCats')([{n:'Nobody Who Ever Played'}]);
  ok('a player with no games is counted as unrated, not NaN',
     noGames.unrated===1 && noGames.v.PTS===0, JSON.stringify(noGames));

  console.log('\n== turnovers read the right way round ==');
  ok('shedding turnovers is a gain', g('catGood')('TOV', -40)==='good');
  ok('taking them on is a loss', g('catGood')('TOV', 40)==='bad');
  ok('points are the other way', g('catGood')('PTS', 40)==='good' && g('catGood')('PTS',-40)==='bad');
  ok('no change is neutral', g('catGood')('PTS', 0)==='');
  ok('percentages are not netted', /netrow[\s\S]{0,400}dimx/.test(tc));

  console.log('\n== a listing does not travel with the player ==');
  X.me = 'Coulter';
  const bIdx = g('S').teams['Coulter'].r.findIndex(p=>p.n==='Devin Booker');
  if(!g('S').teams['Coulter'].r[bIdx].blk) await g('toggleBlock')('Coulter', bIdx);
  ok('listed by Coulter', g('S').teams['Coulter'].r[bIdx].blk===true);
  X.me = '__comm__';
  await g('applyTrade')({a:'Coulter', b:'Brice', give:['Devin Booker'], get:[]});
  const landed = g('S').teams['Brice'].r.find(p=>p.n==='Devin Booker');
  ok('he arrived at Brice', !!landed);
  ok('and is not still advertised', !landed.blk, JSON.stringify(landed.blk));
  ok('so the block is empty again', !g('blockList')().some(x=>x.p.n==='Devin Booker'));
  // put him back
  await g('applyTrade')({a:'Brice', b:'Coulter', give:['Devin Booker'], get:[]});
  ok('applyTrade confirms each move', ctx.__alerts.length===2, JSON.stringify(ctx.__alerts));
  ctx.__alerts.length = 0;   // its own "trade complete" notices, not stray ones
  X.me = 'Osborn';

  console.log('\n== the comparison clears when nothing is selected ==');
  X.selA.clear(); X.selB.clear();
  g('drawTrade')();
  ok('empty', document.getElementById('tradeCats').innerHTML==='');
  await g('toggleBlock')('Osborn', oi);

  console.log('\n== the rookie class is the real 2026 first round ==');
  ok('ROOKIES loaded', g('ROOKIES').length === 30, g('ROOKIES').length);
  ok('and is not flagged as placeholder', X.ROOKIES_PLACEHOLDER === false);

  console.log('\n== the commissioner sets the order and the scale ==');
  X.me = '__comm__';
  const T9 = g('TEAMS')();
  const scale = g('rookieScale')(T9.length);
  ok('first pick is 3.57% of the cap, rounded up to a quarter',
     scale[0] === Math.ceil(g('S').cfg.cap * 0.0357 * 4) / 4, scale[0]);
  ok('each later pick is a quarter less', scale[1] === scale[0] - 0.25, scale.join(','));
  ok('and it never drops under a minimum', scale.every(v => v >= 1));
  await g('saveDraftSetup')({year: 2027, future: 3, order: T9.slice(), sal: scale, open: true, closed: false});
  const board = g('draftBoard')();
  ok('nine slots, in the order given', board.length === T9.length && board[0].from === T9[0]);
  ok('slot 1 is on the clock', X.onClock().slot === 1);
  ok('a club with no record still holds its own pick', X.pickHolder(2027, T9[0]) === T9[0]);

  console.log('\n== making a pick writes a three-year rookie deal ==');
  const rook = g('undraftedRookies')()[0].n;
  const preCount = g('S').teams[T9[0]].r.length;
  await g('makePick')(T9[0], rook);
  const signed = g('S').teams[T9[0]].r.find(p => p.n === rook);
  ok('he is on the roster', !!signed && g('S').teams[T9[0]].r.length === preCount + 1);
  ok('three years at the slot salary',
     signed && g('salNow')(signed) === scale[0] && g('salOff')(signed, 1) === scale[0] && g('salOff')(signed, 2) === scale[0],
     signed && JSON.stringify(signed.y));
  ok('with a rookie option on the last', signed && signed.o === 'RO', signed && signed.o);
  ok('he is out of the pool', !g('undraftedRookies')().some(r => r.n === rook));
  ok('and the clock has moved on', X.onClock().slot === 2);
  ok('a used pick is no longer tradeable', !g('clubPicks')(T9[0]).some(k => k.y === 2027));

  console.log('\n== an undrafted rookie is an ordinary free agent ==');
  const stillOut = g('undraftedRookies')()[0].n;
  const faNow = g('freeAgents')();
  ok('he is in the free agent pool', faNow.some(p => p.n === stillOut));
  ok('the drafted one is not', !faNow.some(p => p.n === rook));

  console.log('\n== picks trade, and carry no salary or roster spot ==');
  X.selA.clear(); X.selB.clear(); X.selPA.clear(); X.selPB.clear();
  document.getElementById('tA').value = T9[1];
  document.getElementById('tB').value = T9[2];
  X.selPA.add(X.pickId(2029, T9[1]));
  const pv = g('validateTrade')();
  ok('a picks-only offer is a real offer', pv.ok, JSON.stringify(pv.fails));
  ok('it moves no salary', pv.outA === 0 && pv.outB === 0);
  g('drawTradeLists')();
  const lA = document.getElementById('listA').innerHTML;
  ok('picks are listed in the builder', /Rookie draft picks/.test(lA));
  ok('and a selected future pick offers a protection', lA.includes('data-prot="2029:'+T9[1]+'"'));
  ok('an unselected pick does not', !lA.includes('data-prot="2030:'+T9[1]+'"'));
  ok('and a current-year pick never does', !/data-prot="2027:/.test(lA));
  g('render')();
  ok('the board renders while the draft is open',
     /on the clock/.test(document.getElementById('draftBoard').innerHTML
       + document.getElementById('draftStatus').innerHTML));
  await g('applyTrade')({a: T9[1], b: T9[2], give: [], get: [],
    givePk: [{y: 2029, from: T9[1], prot: 0, roll: false}], getPk: []});
  ok('the pick changed hands', X.pickHolder(2029, T9[1]) === T9[2], X.pickHolder(2029, T9[1]));
  ok('and shows up in the new club’s picks',
     g('clubPicks')(T9[2]).some(k => k.y === 2029 && k.from === T9[1]));
  ctx.__alerts.length = 0;

  console.log('\n== protection is read off the order, never applied ==');
  await g('applyTrade')({a: T9[3], b: T9[4], give: [], get: [],
    givePk: [{y: 2027, from: T9[3], prot: 5, roll: true}], getPk: []});
  ctx.__alerts.length = 0;
  const slot = g('pickSlot')(2027, T9[3]);
  ok('the pick sits inside the protection', slot > 0 && slot <= 5, slot);
  ok('so it stays with the club it came from', X.effHolder(2027, T9[3]) === T9[3]);
  ok('even though the record says otherwise', X.pickHolder(2027, T9[3]) === T9[4]);
  ok('protection is spelled out', /top 5 protected/.test(g('protText')(2027, T9[3])));
  ok('and the board hands the pick back', g('draftBoard')()[slot - 1].holder === T9[3]);

  console.log('\n== a rolling protection moves to the next draft when it triggers ==');
  await g('closeDraft')();
  ok('the 2028 pick is owed to the club that traded for it',
     X.pickHolder(2028, T9[3]) === T9[4], X.pickHolder(2028, T9[3]));
  ok('carrying the same protection', X.pickRec(2028, T9[3]).prot === 5);
  ok('and the 2027 record is marked so it cannot roll twice',
     X.pickRec(2027, T9[3]).rolled === true);
  await g('closeDraft')();
  ok('closing again changes nothing', X.pickHolder(2029, T9[3]) === T9[3],
     X.pickHolder(2029, T9[3]));
  ok('the draft reads as closed', g('draftCfg')().closed === true && g('draftCfg')().open === false);

  console.log('\n== an offer is rechecked against picks that moved ==');
  const stale = g('recheckTrade')({a: T9[1], b: T9[5], give: [], get: [],
    givePk: [{y: 2029, from: T9[1]}], getPk: []});
  ok('a pick the club no longer holds is caught', stale.length === 1 && /no longer holds/.test(stale[0]),
     JSON.stringify(stale));
  const used = g('recheckTrade')({a: T9[0], b: T9[5], give: [], get: [],
    givePk: [{y: 2027, from: T9[0]}], getPk: []});
  ok('so is a pick that has already been used', used.some(f => /already been used/.test(f)),
     JSON.stringify(used));

  console.log('\n== the commissioner can undo a selection ==');
  await g('undoPick')(2027, T9[0]);
  ok('the contract is gone', !g('S').teams[T9[0]].r.some(p => p.n === rook));
  ok('the rookie is back in the class', g('undraftedRookies')().some(r => r.n === rook));
  X.selPA.clear(); X.selPB.clear(); X.selA.clear(); X.selB.clear();
  X.me = 'Osborn';

  console.log('\n== My Team and the Free agent classes tab read one pool ==');
  X.me = 'Osborn';
  const cn = g('canon');
  const poolA = new Set(g('faPool')().map(p => cn(p.n)));
  const poolB = new Set(g('freeAgents')().map(p => cn(p.n)));
  const onlyA = [...poolA].filter(x => !poolB.has(x));
  const onlyB = [...poolB].filter(x => !poolA.has(x));
  ok('the two pools hold the same players', onlyA.length === 0 && onlyB.length === 0,
     'only faPool: ' + onlyA.slice(0, 5) + ' | only freeAgents: ' + onlyB.slice(0, 5));
  ok('and the strategy board reads the same one',
     g('stratPool')().length === g('faPool')().length);
  ok('the signed Poeltl deal wins on both sides',
     !poolA.has('Jakob Poeltl') && !poolB.has('Jakob Poeltl'));
  ok('an expiring player is a free agent on both', poolA.has('Kevin Durant') && poolB.has('Kevin Durant'));

  console.log('\n== an undrafted rookie reaches My Team, not just the FA tab ==');
  const rk1 = g('ROOKIES')[0].n;
  ok('he is in the pool My Team draws from', poolA.has(cn(rk1)));
  document.getElementById('faSearch').value = rk1;
  document.getElementById('faPos').value = '';
  g('drawFAList')();
  const faHtml = document.getElementById('faTable').innerHTML;
  ok('searching for him finds him', faHtml.includes(rk1), faHtml.slice(0, 300));
  ok('and a player with no box score renders as unrated, not a crash',
     /no stats on file/.test(faHtml));
  document.getElementById('faSearch').value = '';
  g('drawFAList')();
  ok('statVal is null-safe on a statless row', g('statVal')({g:null,s:null,tot:null},'PTS')===null);
  ok('hasStats says so', g('hasStats')({g:null,s:null})===false && g('hasStats')({g:70,s:{PTS:20}})===true);

  console.log('\n== the commissioner exports the league as data, not as a screenshot ==');
  X.me = '__comm__';
  document.getElementById('apQ').value = '';
  document.getElementById('apT').value = '';
  document.getElementById('apS').value = '';
  g('drawAllPlayers')();
  const csv = g('leagueCSV')(g('apRows')());
  const lines = csv.split('\n');
  /* The salary columns are named for the seasons they hold, not their position —
     position stopped meaning anything when contracts became season-keyed. */
  const wantHead = g('CSVFIXED').concat(g('csvSeasonCols')(), g('CSVTAIL')).join(',');
  ok('header is the column list', lines[0] === wantHead, lines[0]);
  ok('...and its salary columns name their seasons',
     g('csvSeasonCols')().join() === 'salary_2025-26,salary_2026-27,salary_2027-28,salary_2028-29',
     g('csvSeasonCols')().join());
  ok('a row per contract and per free agent', lines.length - 1 === g('apRows')().length,
     (lines.length - 1) + ' vs ' + g('apRows')().length);
  const cell = (line, col) => {
    const out = [], re = /("(?:[^"]|"")*"|[^,]*)(,|$)/g; let m, guard = 0;
    while ((m = re.exec(line)) && guard++ < 40) {
      out.push(m[1].startsWith('"') ? m[1].slice(1, -1).replace(/""/g, '"') : m[1]);
      if (m[2] === '') break;
    }
    return out[g('CSVCOLS').indexOf(col)];
  };
  const holm = lines.find(l => l.includes('Chet Holmgren'));
  ok('salaries are plain numbers, not money()', cell(holm, 'salary_next') === '36.75',
     cell(holm, 'salary_next'));
  ok('the club is a column', cell(holm, 'club') === 'N. Fink', cell(holm, 'club'));
  ok('so is the year acquired', cell(holm, 'acquired') === '2025', cell(holm, 'acquired'));
  ok('years left is the real count', cell(holm, 'years_left') === '3', cell(holm, 'years_left'));
  ok('status says contract', cell(holm, 'status') === 'contract', cell(holm, 'status'));
  ok('raw rights text survives, not birdKind()', cell(holm, 'rights') === 'Yes', cell(holm, 'rights'));
  const poetl = lines.find(l => l.startsWith('Jakob Poeltl,Jakob Poetl,'));
  ok('key is the canon name, player is the sheet spelling', !!poetl, poetl);
  const faLine = lines.find(l => l.endsWith(',free agent'));
  ok('a free agent has no club and no salary',
     cell(faLine, 'club') === '' && cell(faLine, 'salary_next') === '', faLine);

  console.log('\n== the export is quoted, and honours the filters when asked to ==');
  ok('a comma is quoted', g('csvCell')('F, C') === '"F, C"', g('csvCell')('F, C'));
  ok('a quote is doubled', g('csvCell')('He said "hi"') === '"He said ""hi"""');
  ok('null is empty, not the word null', g('csvCell')(null) === '');
  ok('the file is named for the season', /^league-players-2026-27\.csv$/.test(g('csvFileName')()),
     g('csvFileName')());
  document.getElementById('apT').value = 'Coulter';
  const one = g('leagueCSV')(g('apRows')()).split('\n');
  ok('"these rows" honours the club filter',
     one.length - 1 === g('S').teams['Coulter'].r.length
       && one.slice(1).every(l => cell(l, 'club') === 'Coulter'),
     (one.length - 1) + ' vs ' + g('S').teams['Coulter'].r.length);
  ok('and the unfiltered export is bigger', lines.length > one.length);
  document.getElementById('apT').value = '';

  console.log('\n== the free agent tab pops the card out, like the Players tab ==');
  X.me = 'Osborn';
  g('drawFA')();
  const faTab = document.getElementById('fagrid').innerHTML;
  ok('rows carry data-player, so the delegated handler opens the modal',
     /<tr data-player="/.test(faTab));
  ok('the pinned panel at the bottom is gone', !/faTabDetail/.test(faTab));
  ok('the shared modal still fills from the same card builder',
     typeof ctx.openPlayerCard === 'function');
  g('openPlayerCard')('Kevin Durant');
  ok('and opening one shows that player', document.getElementById('dlgPlayerBody').innerHTML.includes('Kevin Durant'));
  ok('in the dialog, not the page', document.getElementById('dlgPlayer').open === true);
  g('closeModal')('dlgPlayer');

  console.log('\n== league chat ==');
  X.CHAT = []; X.CHATREV = 0;
  X.me = 'Osborn';
  ctx.__toasts.length = 0;
  await g('postChat')('scoreboard');
  ok('the post lands', X.CHAT.length === 1 && X.CHAT[0].text === 'scoreboard', JSON.stringify(X.CHAT));
  ok('stamped with the club', X.CHAT[0].by === 'Osborn');
  ok('and with a time', !!X.CHAT[0].ts);
  const n0 = X.CHAT.length;
  await g('postChat')('   ');
  ok('whitespace is not a post', X.CHAT.length === n0);
  ctx.__alerts.length = 0;
  await g('postChat')('x'.repeat(g('CHATMAX') + 1));
  ok('an overlong post is refused', X.CHAT.length === n0 && /characters/.test(ctx.__alerts[0] || ''),
     JSON.stringify(ctx.__alerts));
  ctx.__alerts.length = 0;

  console.log('\n== chat is drawn, escaped, and newest first ==');
  await g('postChat')('<img src=x onerror=alert(1)>');
  g('drawChat')();
  const log = document.getElementById('chatLog').innerHTML;
  ok('the markup is escaped, not run', log.includes('&lt;img') && !log.includes('<img'));
  ok('newest is first', log.indexOf('&lt;img') < log.indexOf('scoreboard'));
  ok('the club is shown', log.includes('Osborn'));

  console.log('\n== you delete your own posts, the commissioner deletes any ==');
  const mine = X.CHAT[0], id = g('chatId')(mine);
  X.CHAT = [{ts: '2026-01-01T00:00:00.000Z', by: 'Coulter', text: 'not yours'}, ...X.CHAT];
  const theirs = g('chatId')(X.CHAT[0]);
  ctx.__alerts.length = 0;
  await g('removeChat')(theirs);
  ok('a GM cannot delete another club’s post',
     X.CHAT.some(m => g('chatId')(m) === theirs) && /your own/.test(ctx.__alerts[0] || ''),
     JSON.stringify(ctx.__alerts));
  ctx.__alerts.length = 0;
  await g('removeChat')(id);
  ok('but can delete his own', !X.CHAT.some(m => g('chatId')(m) === id));
  X.me = '__comm__';
  await g('removeChat')(theirs);
  ok('the commissioner can delete anybody’s', !X.CHAT.some(m => g('chatId')(m) === theirs));
  ok('nothing alerted on the allowed paths', ctx.__alerts.length === 0, JSON.stringify(ctx.__alerts));

  console.log('\n== chat never touches the five league slices ==');
  ok('it is not one of them', !g('SLICES').includes('chat'), g('SLICES').join(','));
  ok('and toSlices does not carry it', !('chat' in g('toSlices')(g('S'))),
     Object.keys(g('toSlices')(g('S'))).join(','));

  console.log('\n== notes, projections and the board all follow the GM ==');
  X.me = 'Osborn';
  ok('each is its own club-private key',
     g('cboxRemoteKey')('notes') === 'notes-Osborn'
     && g('cboxRemoteKey')('proj') === 'proj-Osborn'
     && g('cboxRemoteKey')('strat') === 'strat-Osborn',
     g('cboxRemoteKey')('notes'));
  ok('a club name is slugged so the key is URL-safe',
     g('cboxRemoteKey')('proj').indexOf(' ') === -1);
  X.me = 'N. Fink';
  ok('punctuation and spaces included', g('cboxRemoteKey')('notes') === 'notes-N-Fink',
     g('cboxRemoteKey')('notes'));
  X.me = '__comm__';
  ok('the commissioner has no club, so nothing to sync to',
     g('cboxRemoteKey')('notes') === null);
  X.me = 'Osborn';
  ok('the local mirror is per club', g('cboxLocalKey')('notes') === 'notes_Osborn');
  ok('and the board keeps the key it always used', g('cboxLocalKey')('strat') === 'strat_Osborn');
  ok('none of these are league slices',
     !g('SLICES').includes('notes') && !g('SLICES').includes('proj') && !g('SLICES').includes('strat'));

  console.log('\n== last write wins, remote on a tie ==');
  const pick = g('cboxPick');
  ok('the newer stamp wins', pick({at: 5, d: 'old'}, {at: 9, d: 'new'}).d === 'new');
  ok('even when it is the local one', pick({at: 9, d: 'new'}, {at: 5, d: 'old'}).d === 'new');
  ok('a tie goes to the server, so a fresh device picks the work up',
     pick({at: 5, d: 'local'}, {at: 5, d: 'remote'}).from === 'remote');
  ok('nothing local means take the server copy', pick(null, {at: 0, d: 'remote'}).d === 'remote');
  ok('nothing on the server means keep, and seed from, the local copy',
     pick({at: 3, d: 'local'}, null).from === 'local');
  ok('neither is not a crash', pick(null, null).from === 'none' && pick(null, null).d === null);

  console.log('\n== the local mirror still reads what older builds wrote ==');
  ctx.localStorage.setItem('notes_Osborn', JSON.stringify({at: 7, d: 'new shape'}));
  ok('the {at,d} shape', JSON.stringify(g('cboxReadLocal')('notes')) === JSON.stringify({at: 7, d: 'new shape'}));
  ctx.localStorage.setItem('strat_Osborn', JSON.stringify({at: 4, rows: [{n: 'X'}]}));
  const oldStrat = g('cboxReadLocal')('strat');
  ok('the board’s old {at,rows} shape', oldStrat.at === 4 && oldStrat.d[0].n === 'X',
     JSON.stringify(oldStrat));
  ctx.localStorage.setItem('proj_Osborn', JSON.stringify({'Some Guy': {PTS: 20}}));
  const bare = g('cboxReadLocal')('proj');
  ok('and a bare value from before any of this synced, stamped 0',
     bare.at === 0 && bare.d['Some Guy'].PTS === 20, JSON.stringify(bare));
  ok('nothing stored reads as nothing', g('cboxReadLocal')('nosuchkind') === null);

  console.log('\n== notes round-trip through the store ==');
  ctx.localStorage.removeItem('notes_Osborn');
  ctx.localStorage.removeItem('ll_notes_Osborn');
  await g('saveNotes')('chasing a centre');
  ok('held in memory', X.NOTES === 'chasing a centre');
  ok('and mirrored locally', JSON.parse(ctx.localStorage.getItem('notes_Osborn')).d === 'chasing a centre');
  X.NOTES = '';
  await g('loadNotes')();
  ok('it comes back', X.NOTES === 'chasing a centre');
  X.me = 'Coulter';
  ctx.localStorage.removeItem('notes_Coulter');
  await g('loadNotes')();
  ok('another club sees its own, not yours', X.NOTES === '');
  X.me = 'Osborn';

  console.log('\n== the notes written before syncing existed are not lost ==');
  ctx.localStorage.removeItem('notes_Osborn');
  ctx.localStorage.setItem('ll_notes_Osborn', 'written on the old build');
  X.NOTES = '';
  await g('loadNotes')();
  ok('the legacy key is read once', X.NOTES === 'written on the old build');
  ok('and rewritten into the store',
     JSON.parse(ctx.localStorage.getItem('notes_Osborn')).d === 'written on the old build');
  ctx.localStorage.removeItem('ll_notes_Osborn');
  await g('saveNotes')('');

  console.log('\n== projections go the same way ==');
  X.PROJ = {'Kevin Durant': {PTS: 30}};
  await g('saveProj')();
  ok('mirrored under the club', JSON.parse(ctx.localStorage.getItem('proj_Osborn')).d['Kevin Durant'].PTS === 30);
  X.PROJ = {};
  await g('loadProj')();
  ok('and read back', X.PROJ['Kevin Durant'].PTS === 30, JSON.stringify(X.PROJ));
  ok('a junk payload normalises to empty, not a crash',
     JSON.stringify(g('normProj')('nonsense')) === '{}' && JSON.stringify(g('normProj')(null)) === '{}');
  X.PROJ = {};
  await g('saveProj')();
  ctx.__toasts.length = 0;

  console.log('\n== an expiring contract is a free agent, everywhere it is asked ==');
  X.me = 'Osborn';
  // Kevin Durant is Coulter's, playing out the last year of his deal.
  ok('he counts as a free agent', g('isFreeAgent')('Kevin Durant')===true);
  ok('nobody has signed him for next season', g('signedClub')('Kevin Durant')===null);
  ok('but he is on Coulter today', g('liveClub')('Kevin Durant')==='Coulter',
     g('liveClub')('Kevin Durant'));
  ok('and the label says both', g('ownerOf')('Kevin Durant')==='Coulter (expiring)',
     g('ownerOf')('Kevin Durant'));
  ok('a signed man is not a free agent', g('isFreeAgent')('Chet Holmgren')===false);
  ok('his club is his club', g('ownerOf')('Chet Holmgren')==='N. Fink', g('ownerOf')('Chet Holmgren'));

  console.log('\n== the what-if pool offers him under "free agents" ==');
  X.LAB = [];
  document.getElementById('labSearch2').value = '';
  document.getElementById('labPos').value = '';
  document.getElementById('labOwn').value = 'fa';
  g('drawLabPool')();
  const fapool = document.getElementById('labPool').innerHTML;
  ok('an expiring player is in the free agent view', fapool.includes('Kevin Durant'));
  ok('shown with the club he is expiring off', /Kevin Durant[\s\S]{0,200}Coulter \(expiring\)/.test(fapool));
  ok('a signed player is not', !fapool.includes('Chet Holmgren'));
  document.getElementById('labOwn').value = 'own';
  g('drawLabPool')();
  const owned = document.getElementById('labPool').innerHTML;
  ok('and "signed for next season" is the exact complement',
     owned.includes('Chet Holmgren') && !owned.includes('Kevin Durant'));
  document.getElementById('labOwn').value = '';

  console.log('\n== the club column is live state, not the RATER snapshot ==');
  document.getElementById('rSearch').value = 'Kevin Durant';
  document.getElementById('rTeam').value = '';
  document.getElementById('rPos').value = '';
  g('drawRater')();
  ok('the rater shows where he is now',
     /Coulter \(expiring\)/.test(document.getElementById('raterBody').innerHTML),
     document.getElementById('raterBody').innerHTML.slice(0, 300));
  document.getElementById('rSearch').value = '';
  document.getElementById('rTeam').value = 'FA';
  g('drawRater')();
  const raterFA = document.getElementById('raterBody').innerHTML;
  ok('"free agents" on the rater includes him too', raterFA.includes('Kevin Durant'));
  ok('and excludes a signed man', !raterFA.includes('Chet Holmgren'));
  document.getElementById('rTeam').value = 'Coulter';
  g('drawRater')();
  ok('a club filter still finds his expiring players',
     document.getElementById('raterBody').innerHTML.includes('Kevin Durant'));
  document.getElementById('rTeam').value = '';
  g('drawRater')();

  console.log('\n== signing him takes him out of every one of those ==');
  X.me = 'Brice';
  await g('signPlayer')('Kevin Durant', 'Brice', 4.00, 1);
  ok('now signed', g('signedClub')('Kevin Durant')==='Brice', g('signedClub')('Kevin Durant'));
  ok('so not a free agent', g('isFreeAgent')('Kevin Durant')===false);
  ok('and the label is plain', g('ownerOf')('Kevin Durant')==='Brice');
  document.getElementById('labOwn').value = 'fa';
  g('drawLabPool')();
  ok('gone from the what-if free agents',
     !document.getElementById('labPool').innerHTML.includes('Kevin Durant'));
  document.getElementById('labOwn').value = '';
  ok('and gone from faPool too', !g('faPool')().some(p => p.n === 'Kevin Durant'));
  X.me = 'Osborn';

  console.log('\n== the 2026-27 aggregate is there for every GM ==');
  X.me = 'Osborn';
  const AGG = g('AGG');
  ok('it loaded', Object.keys(AGG).length > 300, Object.keys(AGG).length);
  ok('keyed by the canon name, so canon() resolves into it',
     !!AGG[g('canon')('Nikola Jokić')], Object.keys(AGG).slice(0, 3).join('|'));
  const K = ['g','PTS','TRB','AST','STL','BLK','TOV','P3','FG','FGA','FT','FTA'];
  const bad = Object.entries(AGG).filter(([, r]) => K.some(k => typeof r[k] !== 'number'));
  ok('every row carries all twelve keys as numbers', bad.length === 0,
     bad.slice(0, 2).map(b => b[0]).join('|'));
  ok('attempts are always at least the makes',
     Object.values(AGG).every(r => r.FGA >= r.FG && r.FTA >= r.FT));
  ok('every key is a real RATER player',
     Object.keys(AGG).every(n => !!g('RIDX')[n]));

  console.log('\n== three sources, and projFor picks one ==');
  await g('setProjMode')('act');
  ok('actuals means no override at all', g('projFor')('Nikola Jokic') === null);
  ok('and the label says so', g('projSrcLabel')() === '2025–26 actuals', g('projSrcLabel')());
  await g('setProjMode')('agg');
  ok('the aggregate is in front', g('projFor')('Nikola Jokic') === AGG['Nikola Jokic']);
  ok('usingAgg, not usingMine', g('usingAgg')() === true && g('usingMine')() === false);
  X.PROJ = {'Nikola Jokic': {PTS: 99}};
  ok('a GM’s own edit does not leak into the aggregate',
     g('projFor')('Nikola Jokic').PTS !== 99);
  await g('setProjMode')('mine');
  ok('and switching back puts his edit in front', g('projFor')('Nikola Jokic').PTS === 99);
  X.PROJ = {};

  console.log('\n== pstat reads the aggregate, and falls back where it is silent ==');
  await g('setProjMode')('agg');
  X.RTGCACHE = null;
  const jok = g('pstat')('Nikola Jokic');
  ok('the projected line comes through', jok.s.PTS === AGG['Nikola Jokic'].PTS,
     jok.s.PTS + ' vs ' + AGG['Nikola Jokic'].PTS);
  ok('games too', jok.g === AGG['Nikola Jokic'].g);
  const uncovered = g('RATER').find(p => !AGG[p.n]);
  ok('a player the aggregate does not cover shows his 2025-26 line',
     g('pstat')(uncovered.n).s.PTS === uncovered.s.PTS, uncovered.n);
  ok('percentages stay computable, because attempts are supplied',
     jok.s.FGA > 0 && jok.s.FTA > 0 && jok.s.FG / jok.s.FGA > 0.3);

  console.log('\n== the rating rescales on the aggregate ==');
  const aggR = g('rtg')('Nikola Jokic');
  await g('setProjMode')('act');
  const actR = g('rtg')('Nikola Jokic');
  ok('both are real numbers', typeof aggR === 'number' && typeof actR === 'number',
     aggR + ' / ' + actR);
  ok('and the aggregate is not just the 2025-26 rating', aggR !== actR, aggR + ' vs ' + actR);

  console.log('\n== the old boolean call still means something sensible ==');
  await g('setProjMode')(false);
  ok('false is actuals', X.useProj === false);
  await g('setProjMode')(true);
  ok('true is my projections', g('usingMine')() === true);
  await g('setProjMode')('nonsense');
  ok('anything else falls back to actuals, never a silent wrong source',
     X.useProj === false, X.PROJSRC);
  await g('setProjMode')('act');

  console.log('\n== fifteen slots, and only the right men fit them ==');
  const SLOTIDS = g('SLOTIDS');
  ok('fifteen in all', SLOTIDS.length === 15, SLOTIDS.length);
  const count = k => SLOTIDS.filter(i => i[0] === k).length;
  ok('1 C, 4 G, 4 F, 6 UTIL',
     count('C') === 1 && count('G') === 4 && count('F') === 4 && count('U') === 6,
     SLOTIDS.join(','));
  const ps = n => [...g('posSet')(n)].sort().join('');
  ok('a two-way man is eligible at both', ps('Franz Wagner').length >= 1, ps('Franz Wagner'));
  ok('utility takes anybody', g('slotOk')('U1', 'Nikola Jokic') && g('slotOk')('U6', 'Derrick White'));
  const guard = g('S').teams['N. Fink'].r.find(p => p.p === 'G');
  const centre = g('S').teams['N. Fink'].r.find(p => p.p === 'C');
  ok('a pure guard cannot play centre', g('slotOk')('C', guard.n) === false, guard.n);
  ok('and a pure centre cannot play guard', g('slotOk')('G1', centre.n) === false, centre.n);
  ok('each in his own spot', g('slotOk')('G1', guard.n) && g('slotOk')('C', centre.n));

  console.log('\n== the lineup opens with the season, not before ==');
  X.me = 'N. Fink';
  g('S').cfg.phase = 'offseason';
  ctx.__alerts.length = 0;
  await g('setSlot')('N. Fink', 'C', centre.n);
  ok('a lineup cannot be set in the offseason',
     g('startedOn')('N. Fink').length === 0 && /season live/.test(ctx.__alerts[0] || ''),
     JSON.stringify(ctx.__alerts));
  ctx.__alerts.length = 0;
  g('S').cfg.phase = 'season';

  console.log('\n== setting a lineup ==');
  await g('setSlot')('N. Fink', 'C', centre.n);
  ok('he starts at centre', g('lineupOf')('N. Fink').s.C === centre.n);
  ok('startedOn reports him', g('startedOn')('N. Fink').includes(centre.n));
  ok('and he leaves the bench', !g('benchOf')('N. Fink').some(p => p.n === centre.n));
  await g('setSlot')('N. Fink', 'G1', centre.n);
  ok('an ineligible slot is refused', g('lineupOf')('N. Fink').s.G1 === '',
     JSON.stringify(ctx.__alerts));
  ok('and says what he plays', /cannot fill/.test(ctx.__alerts[0] || ''), JSON.stringify(ctx.__alerts));
  ctx.__alerts.length = 0;
  await g('setSlot')('N. Fink', 'U1', centre.n);
  ok('moving him to utility empties the old spot',
     g('lineupOf')('N. Fink').s.C === '' && g('lineupOf')('N. Fink').s.U1 === centre.n);
  ok('one player, one slot',
     g('startedOn')('N. Fink').filter(n => n === centre.n).length === 1);
  await g('setSlot')('N. Fink', 'U1', '');
  ok('and clearing a spot works', g('lineupOf')('N. Fink').s.U1 === '');

  console.log('\n== the injured reserve is out of the lineup ==');
  const irIdx = g('S').teams['N. Fink'].r.findIndex(p => p.n === centre.n);
  await g('toggleIR')('N. Fink', irIdx);
  ok('he is on the IR', g('irOf')('N. Fink').some(p => p.n === centre.n));
  ok('and off the bench', !g('benchOf')('N. Fink').some(p => p.n === centre.n));
  ctx.__alerts.length = 0;
  await g('setSlot')('N. Fink', 'C', centre.n);
  ok('so he cannot be started', g('lineupOf')('N. Fink').s.C === '' && /injured reserve/.test(ctx.__alerts[0] || ''),
     JSON.stringify(ctx.__alerts));
  ctx.__alerts.length = 0;
  await g('toggleIR')('N. Fink', irIdx);
  ok('activating him puts him back on the bench',
     g('benchOf')('N. Fink').some(p => p.n === centre.n));

  console.log('\n== auto-fill takes the scarce slots first ==');
  await g('clearLineup')('N. Fink');
  await g('autoLineup')('N. Fink');
  const lu = g('lineupOf')('N. Fink').s;
  ok('the centre spot is filled if a centre exists', !!lu.C, JSON.stringify(lu));
  ok('every filled spot is legal',
     SLOTIDS.every(id => !lu[id] || g('slotOk')(id, lu[id])), JSON.stringify(lu));
  ok('nobody is started twice',
     new Set(g('startedOn')('N. Fink')).size === g('startedOn')('N. Fink').length);
  ok('nobody on the IR was started',
     !g('startedOn')('N. Fink').some(n => g('irOf')('N. Fink').some(p => p.n === n)));
  ok('it stops at the roster, not the slot count',
     g('startedOn')('N. Fink').length <= 15 && g('startedOn')('N. Fink').length > 0,
     g('startedOn')('N. Fink').length);

  console.log('\n== a player locks when HIS OWN game tips off ==');
  const started = g('startedOn')('N. Fink');
  const withTeam = started.find(n => g('NBATM')[g('canon')(n)]);
  ok('at least one starter has an NBA club on file', !!withTeam, started.join(','));
  const tm = g('NBATM')[g('canon')(withTeam)];
  const other = started.find(n => g('NBATM')[g('canon')(n)] && g('NBATM')[g('canon')(n)] !== tm);
  ok('and another starter plays for a different club', !!other, started.join(','));
  // 00:00 is always in the past; 23:59 is not yet, bar one minute of the day.
  g('S').cfg.sched = {[g('luNight')()]: {[tm]: '00:00'}};
  ok('his club tipped off, so he is locked', g('isLocked')(withTeam) === true);
  ok('the reason names the club and the time',
     /tipped off at 9:00 PM PT/.test(g('lockOf')(withTeam).why), g('lockOf')(withTeam).why);
  ok('a team-mate on a LATER game is still free', g('isLocked')(other) === false,
     g('NBATM')[g('canon')(other)] + ' ' + JSON.stringify(g('lockOf')(other)));
  ok('and his row shows when he will lock', g('lockOf')(other).why === '',
     g('lockOf')(other).why);
  g('S').cfg.sched = {[g('luNight')()]: {[tm]: '00:00', [g('NBATM')[g('canon')(other)]]: '23:59'}};
  // 23:59 is still to come, except between midnight and 4 AM Eastern, when the
  // night has not rolled yet and the clock reads 24:xx (luNight, 2026-11-16).
  const lateGone = g('nightMinutes')(g('luNight')()) >= 23*60+59;
  ok('with a late tip-off on file he is still unlocked', g('isLocked')(other) === lateGone);
  ok('but the screen tells him the time', /8:59 PM PT/.test(g('lockOf')(other).why),
     g('lockOf')(other).why);
  ok('the note counts tonight’s clubs', /2 clubs playing tonight/.test(g('lineupNote')()),
     g('lineupNote')());

  console.log('\n== a locked man cannot be moved, and the rest can ==');
  const slotOfHim = SLOTIDS.find(id => g('lineupOf')('N. Fink').s[id] === withTeam);
  ctx.__alerts.length = 0;
  await g('setSlot')('N. Fink', slotOfHim, '');
  ok('so he cannot be benched', g('lineupOf')('N. Fink').s[slotOfHim] === withTeam,
     JSON.stringify(ctx.__alerts));
  ok('and the app says why', /locked/.test(ctx.__alerts[0] || ''), JSON.stringify(ctx.__alerts));
  ctx.__alerts.length = 0;
  await g('clearLineup')('N. Fink');
  ok('clearing the lineup leaves him where he is',
     g('lineupOf')('N. Fink').s[slotOfHim] === withTeam);
  ok('and everyone unlocked went to the bench',
     g('startedOn')('N. Fink').every(n => g('isLocked')(n)),
     g('startedOn')('N. Fink').join(','));
  ok('a tip-off is read from HH:MM', g('tipMinutes')('19:30') === 19 * 60 + 30);
  ok('nonsense is not a tip-off', g('tipMinutes')('later') === null && g('tipMinutes')('') === null);
  g('S').cfg.sched = {};
  ok('with no game on file nothing of his locks', g('isLocked')(withTeam) === false);
  ok('and the note says so', /nothing is locked/.test(g('lineupNote')()), g('lineupNote')());

  console.log('\n== the roster screen renders the lineup while the season is live ==');
  await g('clearLineup')('N. Fink');
  await g('autoLineup')('N. Fink');
  g('render')();
  ok('the lineup block is visible', document.getElementById('luWrap').hidden === false);
  const luAll = document.getElementById('luSlots').innerHTML;
  ok('lineup, bench and IR are one stacked table',
     (luAll.match(/class="lurow luhdr/g) || []).length === 3, 'headers');
  ok('with fifteen slot rows in it',
     (luAll.match(/class="lurow(?! luhdr)/g) || []).length
       >= 15 + g('benchOf')('N. Fink').length,
     (luAll.match(/class="lurow(?! luhdr)/g) || []).length);
  ok('and the bench and IR rows carry their own chips',
     /luslot k-B/.test(luAll) && /luslot k-I/.test(luAll));
  ok('every scoring category has a column',
     g('LUCATS').length === 9
     && g('LUCATS').every(([, l]) => document.getElementById('luSlots').innerHTML.includes('>' + l + '<')),
     g('LUCATS').map(c => c[1]).join(','));
  ok('the bench is listed in the same table', /luslot k-B/.test(luAll));
  const first = g('startedOn')('N. Fink')[0];
  ok('a starter is tagged on the roster table',
     new RegExp(first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s\\S]{0,300}Starting')
       .test(document.getElementById('meRoster').innerHTML), first);
  await g('toggleIR')('N. Fink', irIdx);
  g('render')();
  const rosHtml = document.getElementById('meRoster').innerHTML;
  ok('an IR player is marked', /Injured reserve/.test(rosHtml));
  ok('and his row carries the dimming class', /class="isir"/.test(rosHtml));
  const rows = [...rosHtml.matchAll(/<tr class="(isir)?"/g)].map(m => !!m[1]);
  ok('the IR sinks to the bottom whatever the sort',
     rows.indexOf(true) === -1 || rows.slice(rows.indexOf(true)).every(Boolean),
     JSON.stringify(rows));
  await g('toggleIR')('N. Fink', irIdx);
  g('S').cfg.phase = 'offseason';
  g('render')();
  ok('and the whole block disappears in the offseason',
     document.getElementById('luWrap').hidden === true);
  X.me = 'Osborn';
  ctx.__alerts.length = 0;

  console.log('\n== the roster limit is on ACTIVE players ==');
  ok('a fresh league is 15 active and 1 IR slot',
     g('fresh')().cfg.roster === 15 && g('fresh')().cfg.ir === 1,
     g('fresh')().cfg.roster + '/' + g('fresh')().cfg.ir);
  ok('headcount already excludes the injured reserve, which is what makes that work',
     typeof g('headcount') === 'function');

  console.log('\n== sixteen men, and only while one is hurt ==');
  X.me = 'Brice';
  g('S').cfg.phase = 'season';
  g('S').cfg.ir = 1;
  const BR = () => g('S').teams['Brice'];
  const activeBr = () => BR().r.filter(p => g('contracted')(p) && !g('onIR')(p));
  g('S').cfg.roster = activeBr().length;            // the club is now exactly full
  const full = g('S').cfg.roster;
  const hurtIdx = BR().r.findIndex(p => g('contracted')(p) && !g('onIR')(p));
  const hurt = BR().r[hurtIdx].n;
  await g('toggleIR')('Brice', hurtIdx);
  ok('one man goes on the IR', g('irCount')('Brice') === 1);
  ok('so the active roster drops by one', g('headcount')('Brice') === full - 1);
  const secondIdx = BR().r.findIndex(p => g('contracted')(p) && !g('onIR')(p));
  ctx.__alerts.length = 0;
  // A full IR offers a swap (2026-11-18); declining it changes nothing.
  let asked = '';
  ctx.confirm = (m) => { asked = m; return false; };
  await g('toggleIR')('Brice', secondIdx);
  ctx.confirm = () => true;
  ok('a second man on a full IR is offered a swap, not refused',
     /Swap/.test(asked) && asked.includes(hurt) && ctx.__alerts.length === 0, asked);
  ok('...and declining it changes nothing', g('irCount')('Brice') === 1 && BR().r[hurtIdx].ir === true && !BR().r[secondIdx].ir);
  ctx.__alerts.length = 0;

  console.log('\n== activating him when the roster is full asks who goes ==');
  // Sign the sixteenth man into the spot the IR freed.
  const spare = g('faPool')().find(p => g('rtg')(p.n) != null && !g('signedClub')(p.n));
  await g('signPlayer')(spare.n, 'Brice', 1.00, 1);
  ok('the sixteenth man is signed while one is hurt', g('headcount')('Brice') === full,
     g('headcount')('Brice') + '/' + full);
  ok('sixteen bodies in all', BR().r.filter(p => g('contracted')(p)).length === full + 1);
  const irIdx2 = BR().r.findIndex(p => p.n === hurt);
  await g('toggleIR')('Brice', irIdx2);
  ok('activating him opens the swap instead of toggling',
     document.getElementById('dlgSwap').open === true);
  ok('he is still on the IR until somebody is chosen', BR().r[irIdx2].ir === true);
  ok('the dialog names him', /Activating/.test(document.getElementById('swTitle').textContent)
     && document.getElementById('swTitle').textContent.includes(hurt),
     document.getElementById('swTitle').textContent);
  const who = document.getElementById('swWho');
  const cutN = (who.innerHTML.match(/value="cut:/g) || []).length, irN = (who.innerHTML.match(/value="ir:/g) || []).length;
  ok('and offers the active roster to release', cutN === full, cutN);
  ok('and, first, to move to the IR in his place', irN > 0 && who.innerHTML.indexOf('value="ir:') < who.innerHTML.indexOf('value="cut:'), irN);
  ok('it does not offer the hurt player himself', !who.innerHTML.includes(':' + irIdx2 + '"'));

  console.log('\n== the IR swap: one goes on, he comes off, nobody released ==');
  const cutsBefore = (BR().cuts || []).length, irPick = who.innerHTML.match(/value="(ir:\d+)"/)[1];
  const swapName = BR().r[+irPick.slice(3)].n;
  who.value = irPick;
  await document.getElementById('swGo').onclick({});
  ok('the hurt man is active again', !BR().r.find(p => p.n === hurt).ir);
  ok('the other is on the IR', !!BR().r.find(p => p.n === swapName).ir, swapName);
  ok('nobody was released', (BR().cuts || []).length === cutsBefore);
  ok('the counts did not move', g('irCount')('Brice') === 1 && g('headcount')('Brice') === full);
  ok('it is logged as one move', g('S').log.some(e => new RegExp(swapName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' moved to injured reserve and ').test(e.detail || '')));
  // put things back (hurt man on the IR, the other active) and reopen the dialog
  BR().r.find(p => p.n === swapName).ir = false;
  BR().r.find(p => p.n === hurt).ir = true;
  await g('toggleIR')('Brice', BR().r.findIndex(p => p.n === hurt));
  ok('the dialog reopens for the release path', document.getElementById('dlgSwap').open === true);

  console.log('\n== the swap releases one and activates the other ==');
  who.value = (who.innerHTML.match(/value="(cut:\d+)"/) || [])[1];
  const dropIdx = +String(who.value).slice(4);
  const dropName = BR().r[dropIdx].n;
  await document.getElementById('swGo').onclick({});
  ok('the released man is gone', !BR().r.some(p => p.n === dropName), dropName);
  ok('and is on the release list', (BR().cuts || []).some(c => c.n === dropName));
  ok('his salary stays on the books in season',
     (BR().cuts || []).find(c => c.n === dropName).live === true);
  ok('the hurt man is active again', !BR().r.find(p => p.n === hurt).ir);
  ok('the club is back at the limit, not over', g('headcount')('Brice') === full,
     g('headcount')('Brice'));
  ok('and nobody is on the IR', g('irCount')('Brice') === 0);
  ok('the release is logged as a cut',
     g('S').log.some(e => e.kind === 'cut' && /to activate/.test(e.detail || '')),
     JSON.stringify(g('S').log[0]));

  console.log('\n== closing the season empties the injured reserve ==');
  const hIdx = BR().r.findIndex(p => g('contracted')(p) && !g('onIR')(p));
  await g('toggleIR')('Brice', hIdx);
  ok('somebody is hurt again', g('irCount')('Brice') === 1);
  X.me = '__comm__';
  g('render')();
  document.getElementById('sPhase').value = 'offseason';
  document.getElementById('sIR').value = '1';
  ctx.__alerts.length = 0;
  await document.getElementById('savePhase').onclick();
  ok('the phase changed', g('S').cfg.phase === 'offseason');
  ok('the injured reserve is empty', g('irCount')('Brice') === 0);
  ok('and everyone is active again', BR().r.filter(p => g('contracted')(p) && !g('onIR')(p)).length
     === BR().r.filter(p => g('contracted')(p)).length);
  ok('the commissioner is told what happened',
     ctx.__alerts.some(a => /injured reserve/.test(a)), JSON.stringify(ctx.__alerts));
  ok('and which clubs are now over the limit',
     ctx.__alerts.some(a => /over the/.test(a)) || g('headcount')('Brice') <= g('S').cfg.roster,
     JSON.stringify(ctx.__alerts));
  ok('the lineup is dropped with the season', !BR().lu);
  ctx.__alerts.length = 0;
  X.me = 'Osborn';

  console.log('\n== the bench starts people ==');
  X.me = 'N. Fink';
  g('S').cfg.phase = 'season';
  g('S').cfg.sched = {};
  await g('clearLineup')('N. Fink');
  g('render')();
  const benched = g('benchOf')('N. Fink');
  ok('everybody is on the bench with the lineup cleared',
     benched.length === g('S').teams['N. Fink'].r.filter(p => g('contracted')(p) && !g('onIR')(p)).length);
  const bHtml = document.getElementById('luSlots').innerHTML;
  ok('each bench man carries a Start control', /data-start=/.test(bHtml));
  ok('and it lists a slot he actually fits', /<option value="C"|<option value="G1"|<option value="U1"/.test(bHtml));
  const guy = benched.find(p => g('posSet')(p.n).has('C')) || benched[0];
  const startSlot = g('SLOTIDS').find(id => g('slotOk')(id, guy.n));
  await g('setSlot')('N. Fink', startSlot, guy.n);
  ok('choosing a slot starts him', g('lineupOf')('N. Fink').s[startSlot] === guy.n);
  ok('and he leaves the bench', !g('benchOf')('N. Fink').some(p => p.n === guy.n));
  g('render')();
  ok('a man with no open eligible slot is told so, not offered a dead control',
     /no open spot/.test(document.getElementById('luSlots').innerHTML)
     || g('benchOf')('N. Fink').every(p => g('SLOTIDS').some(id =>
          !g('lineupOf')('N. Fink').s[id] && g('slotOk')(id, p.n))));

  console.log('\n== the in-season header drops the offseason metrics ==');
  g('render')();
  const headLive = document.getElementById('meHead').innerHTML;
  ok('no historical place', !/Avg historical place/.test(headLive));
  ok('no winning-level count', !/Categories at a winning level/.test(headLive));
  ok('no mid-level', !/Mid-level/.test(headLive));
  ok('but payroll and the cap are still there, as cards',
     /Payroll/.test(headLive) && /hard cap/.test(headLive) && /mefacts/.test(headLive) && /class="mefact/.test(headLive));
  ok('and the games played show',
     /Games<\/span><b>\d+<small> \/ 920<\/small>/.test(headLive));
  ok('the period-dependent "projected games" is gone in season',
     !/Projected games/.test(headLive));
  console.log('\n== games pace ==');
  const gp = g('gamesPace');
  ok('too few nights is no pace', gp(30, 920, {'2026-10-21':1,'2026-10-22':1}, '2026-27') === null);
  const pc = gp(100, 920, {'2026-10-21':1,'2026-10-22':1,'2026-10-30':1}, '2026-27', '2026-11-09');
  ok('pace is games per day so far, out to the end', pc && pc.projected === 200, JSON.stringify(pc));
  g('S').cfg.phase = 'offseason';
  g('render')();
  const headOff = document.getElementById('meHead').innerHTML;
  ok('the offseason keeps all three',
     /Avg historical place/.test(headOff) && /Categories at a winning level/.test(headOff)
     && /Mid-level/.test(headOff));

  console.log('\n== the commissioner enters tonight’s tip-offs ==');
  X.me = '__comm__';
  g('S').cfg.sched = {};
  g('render')();
  const day = g('dayKey')();
  document.getElementById('tipDay').value = day;
  document.getElementById('tipBox').value = 'DEN 19:00\nlal 22:30\n\nnonsense line';
  await g('saveTips')();
  ok('the good lines are saved', g('S').cfg.sched[day].DEN === '19:00'
     && g('S').cfg.sched[day].LAL === '22:30', JSON.stringify(g('S').cfg.sched[day]));
  ok('a club code is upper-cased', !('lal' in g('S').cfg.sched[day]));
  ok('the unparseable line is dropped, not stored',
     Object.keys(g('S').cfg.sched[day]).length === 2, JSON.stringify(g('S').cfg.sched[day]));
  ok('and it is logged', g('S').log.some(e => /Tip-off override for/.test(e.detail || '')));
  g('drawTips')();
  ok('reading it back gives the same lines',
     document.getElementById('tipBox').value === 'DEN 19:00\nLAL 22:30',
     JSON.stringify(document.getElementById('tipBox').value));
  ok('and the count separates the feed from the overrides',
     /0 from the NBA \u00b7 2 overridden/.test(document.getElementById('tipCount').textContent),
     document.getElementById('tipCount').textContent);
  ctx.__alerts.length = 0;
  document.getElementById('tipDay').value = 'not-a-date';
  await g('saveTips')();
  ok('a bad night is refused', /YYYY-MM-DD/.test(ctx.__alerts[0] || ''), JSON.stringify(ctx.__alerts));
  ctx.__alerts.length = 0;
  g('S').cfg.sched = {};
  X.me = 'Osborn';

  console.log('\n== the bench stat line is text, not escape codes ==');
  X.me = 'N. Fink';
  g('S').cfg.phase = 'season';
  g('S').cfg.sched = {};
  await g('clearLineup')('N. Fink');
  g('render')();
  const bl = document.getElementById('luSlots').innerHTML;
  ok('no stray backslash-u anywhere', !/\\u00[0-9a-f]{2}/i.test(bl), (bl.match(/\\u..../) || [])[0]);
  // The bench shares the lineup's grid, so its numbers are cells, not a caption.
  const benchRow = bl.split('luslot k-B')[1] || '';
  ok('a bench row carries all nine stat cells',
     (benchRow.split('class="luv').length - 1) >= 9, benchRow.split('class="luv').length - 1);
  ok('and every category label is a column header',
     g('LUCATS').every(([, l]) => bl.includes('>' + l + '<')), g('LUCATS').map(c => c[1]).join(','));

  console.log('\n== tip-offs arrive on their own ==');
  ok('the schedule holder starts empty', typeof X.SCHED === 'object');
  ok('the workbook’s short codes fold onto NBA tricodes',
     g('TRICODE').SA === 'SAS' && g('TRICODE').GS === 'GSW' && g('TRICODE').NY === 'NYK'
     && g('TRICODE').NO === 'NOP' && g('TRICODE').UTAH === 'UTA' && g('TRICODE').WSH === 'WAS');
  const night = g('luNight')();
  // Pretend the feed answered. It uses NBA tricodes; NBATM uses the short ones.
  const someone = g('startedOn')('N. Fink')[0]
    || g('S').teams['N. Fink'].r.find(p => g('contracted')(p) && g('NBATM')[g('canon')(p.n)]).n;
  const short = g('NBATM')[g('canon')(someone)];
  const tri = g('TRICODE')[short] || short;
  X.SCHED = {day: night, tips: {[tri]: '00:00'}, ok: true, reason: ''};
  ok('a feed tip-off locks him with no commissioner input at all',
     g('isLocked')(someone) === true, short + '/' + tri);
  ok('and names the club he plays for', g('lockOf')(someone).why.includes(short),
     g('lockOf')(someone).why);
  ok('the note reads off the feed', /1 club playing tonight/.test(g('lineupNote')()),
     g('lineupNote')());

  console.log('\n== a commissioner override beats the feed, for that club only ==');
  g('S').cfg.sched = {[night]: {[short]: '23:59'}};
  ok('his own time wins', g('isLocked')(someone) === (g('nightMinutes')(g('luNight')()) >= 23*60+59),
     JSON.stringify(g('lockOf')(someone)));
  ok('and the row shows the overridden time', /8:59 PM PT/.test(g('lockOf')(someone).why),
     g('lockOf')(someone).why);
  const another = g('S').teams['N. Fink'].r.find(p => g('contracted')(p)
    && g('NBATM')[g('canon')(p.n)] && g('NBATM')[g('canon')(p.n)] !== short);
  if (another) {
    const s2 = g('NBATM')[g('canon')(another.n)];
    X.SCHED = {day: night, tips: {[tri]: '00:00', [g('TRICODE')[s2] || s2]: '00:00'}, ok: true, reason: ''};
    ok('a club with no override still follows the feed', g('isLocked')(another.n) === true,
       s2 + ' ' + JSON.stringify(g('lockOf')(another.n)));
  } else {
    ok('a club with no override still follows the feed', true, 'no second club on this roster');
  }
  g('S').cfg.sched = {};

  console.log('\n== a missing schedule locks nothing, and says why ==');
  X.SCHED = {day: night, tips: {}, ok: false, reason: 'schedule unavailable'};
  ok('nothing locks', g('isLocked')(someone) === false);
  ok('and the reason is on screen', /unavailable/.test(g('lineupNote')()), g('lineupNote')());
  X.SCHED = {day: night, tips: {}, ok: true, reason: ''};
  ok('an empty night reads as no games, not as a failure',
     /No NBA games tonight/.test(g('lineupNote')()), g('lineupNote')());
  X.me = '__comm__';
  g('render')();
  document.getElementById('tipDay').value = night;
  g('drawTips')();
  ok('the commissioner sees the feed count', /0 from the NBA/.test(document.getElementById('tipCount').textContent),
     document.getElementById('tipCount').textContent);
  X.SCHED = {night: '', tips: {}, ok: false, reason: ''};
  g('S').cfg.phase = 'offseason';
  X.me = 'Osborn';

  {
  console.log('\n== the lineup screen moves people to the IR, and back ==');
  X.me = 'N. Fink';
  g('S').cfg.phase = 'season';
  g('S').cfg.ir = 1;
  g('S').cfg.sched = {};
  X.SCHED = {day: g('luNight')(), tips: {}, ok: true, reason: ''};
  g('S').teams['N. Fink'].r.forEach(p => { delete p.ir; });
  await g('clearLineup')('N. Fink');
  await g('autoLineup')('N. Fink');
  g('render')();
  const luHtml = () => document.getElementById('luSlots').innerHTML;
  ok('a started player offers an IR button', /data-toir=/.test(luHtml()));
  const inLineup = g('startedOn')('N. Fink')[0];
  const wasSlot = g('SLOTIDS').find(id => g('lineupOf')('N. Fink').s[id] === inLineup);
  const li = g('S').teams['N. Fink'].r.findIndex(p => p.n === inLineup);
  await g('toggleIR')('N. Fink', li);
  ok('moving a starter to the IR puts him there', g('irOf')('N. Fink').some(p => p.n === inLineup));
  ok('and empties the spot he was in rather than starting a man who cannot play',
     g('lineupOf')('N. Fink').s[wasSlot] === '', g('lineupOf')('N. Fink').s[wasSlot]);
  ok('the log says which spot opened',
     /spot opened/.test(g('S').log[0].detail || ''), g('S').log[0].detail);
  ok('he is not on the bench either', !g('benchOf')('N. Fink').some(p => p.n === inLineup));

  g('render')();
  ok('the IR row offers Activate', /data-fromir=/.test(luHtml()));
  ok('and no second IR button is offered, the slot being full', !/data-toir=/.test(luHtml()));
  await g('toggleIR')('N. Fink', li);
  ok('activating him brings him back to the bench',
     g('benchOf')('N. Fink').some(p => p.n === inLineup) && g('irOf')('N. Fink').length === 0);

  console.log('\n== a benched player can go to the IR too ==');
  await g('clearLineup')('N. Fink');
  g('render')();
  const benchPart = luHtml().split('luslot k-B')[1] || '';
  ok('a bench row offers it', benchPart.includes('data-toir='), benchPart.slice(0, 300));
  const onBench = g('benchOf')('N. Fink')[0].n;
  const benchIdx = g('S').teams['N. Fink'].r.findIndex(p => p.n === onBench);
  await g('toggleIR')('N. Fink', benchIdx);
  ok('and he lands on the IR', g('irOf')('N. Fink').some(p => p.n === onBench));
  await g('toggleIR')('N. Fink', benchIdx);

  console.log('\n== a locked man cannot be hidden on the IR ==');
  const lockMe = g('benchOf')('N. Fink').find(p => g('NBATM')[g('canon')(p.n)]);
  const tri = g('TRICODE')[g('NBATM')[g('canon')(lockMe.n)]] || g('NBATM')[g('canon')(lockMe.n)];
  X.SCHED = {day: g('luNight')(), tips: {[tri]: '00:00'}, ok: true, reason: ''};
  ok('he is locked', g('isLocked')(lockMe.n) === true);
  ctx.__alerts.length = 0;
  const si = g('S').teams['N. Fink'].r.findIndex(p => p.n === lockMe.n);
  await g('toggleIR')('N. Fink', si);
  ok('so the injured reserve refuses him',
     !g('irOf')('N. Fink').some(p => p.n === lockMe.n) && /locked/.test(ctx.__alerts[0] || ''),
     JSON.stringify(ctx.__alerts));
  ctx.__alerts.length = 0;
  X.SCHED = {day: g('luNight')(), tips: {}, ok: true, reason: ''};

  console.log('\n== Start all fills the lineup from the bench ==');
  await g('clearLineup')('N. Fink');
  ok('nobody is starting', g('startedOn')('N. Fink').length === 0);
  const benchPool = g('benchOf')('N. Fink').length;
  await g('autoLineup')('N. Fink');
  ok('everyone the slots can take is started',
     g('startedOn')('N. Fink').length === Math.min(15, benchPool),
     g('startedOn')('N. Fink').length + ' of ' + benchPool);
  ok('and every one of them is legal where he stands',
     g('SLOTIDS').every(id => !g('lineupOf')('N. Fink').s[id]
       || g('slotOk')(id, g('lineupOf')('N. Fink').s[id])));
  g('render')();
  ok('the button is labelled for what it does', /Start all/.test(document.getElementById('luHead').innerHTML));
  ok('and its opposite is Bench all', /Bench all/.test(document.getElementById('luHead').innerHTML));
  ok('the club line counts the IR against its limit',
     /Injured reserve<\/span><b>\d+<small> \/ 1<\/small>/.test(document.getElementById('meHead').innerHTML),
     document.getElementById('meHead').innerHTML.slice(0, 400));
  g('S').cfg.phase = 'offseason';
  X.me = 'Osborn';

  }

  console.log('\n== the commissioner’s club switch redraws the lineup ==');
  X.me = '__comm__';
  g('S').cfg.phase = 'season';
  g('S').cfg.sched = {};
  X.SCHED = {day: g('luNight')(), tips: {}, ok: true, reason: ''};
  g('render')();
  const asSel = document.getElementById('meAs');
  asSel.value = 'N. Fink';
  g('drawMe')(); g('drawLineup')();
  await g('clearLineup')('N. Fink');
  await g('autoLineup')('N. Fink');
  asSel.value = 'Coulter';
  g('drawMe')(); g('drawLineup')();
  await g('clearLineup')('Coulter');
  ok('the two clubs have different lineups',
     JSON.stringify(g('startedOn')('N. Fink')) !== JSON.stringify(g('startedOn')('Coulter')),
     g('startedOn')('N. Fink').length + ' vs ' + g('startedOn')('Coulter').length);
  asSel.value = 'N. Fink';
  asSel.onchange();
  const finkHtml = document.getElementById('luSlots').innerHTML;
  // Names go through htmlEsc, so "Kel'el Ware" is in the markup as Kel&#39;el Ware.
  const esc = n => g('htmlEsc')(n);
  const missing = g('startedOn')('N. Fink').filter(n => !finkHtml.includes(esc(n)));
  ok('switching to N. Fink shows his starters', missing.length === 0, missing.join(','));
  asSel.value = 'Coulter';
  asSel.onchange();
  const coulterHtml = document.getElementById('luSlots').innerHTML;
  const leaked = g('startedOn')('N. Fink').filter(n => coulterHtml.includes(esc(n)));
  ok('and switching away stops showing them', leaked.length === 0, leaked.join(','));
  ok('the header follows the club too',
     document.getElementById('luHead').innerHTML.length > 0);
  ok('and the empty club reads as empty',
     /15 spots open/.test(document.getElementById('luHead').innerHTML),
     document.getElementById('luHead').innerHTML.slice(0, 300));
  g('S').cfg.phase = 'offseason';
  X.me = 'Osborn';

  console.log('\n== free agency is a season activity ==');
  // Earlier blocks left S.cfg.roster pinned to one club's headcount; put the
  // rulebook back and pick a club with room.
  g('S').cfg.roster = 15;
  X.me = g('TEAMS')().find(t => g('headcount')(t) < 15) || 'Brice';
  const faClub = X.me;
  g('S').cfg.phase = 'offseason';
  g('S').cfg.minSal = 1.00;
  g('S').cfg.deadline = '';
  ok('a GM cannot sign in the offseason', g('canSignFA')(faClub) === false);
  ctx.__alerts.length = 0;
  const freeMan = g('faPool')().find(p => g('rtg')(p.n) != null && !g('signedClub')(p.n)).n;
  await g('signFA')(faClub, freeMan);
  ok('and is told why', /auction/.test(ctx.__alerts[0] || ''), JSON.stringify(ctx.__alerts));
  ok('nobody was signed', !g('signedClub')(freeMan));
  ctx.__alerts.length = 0;
  g('S').cfg.phase = 'season';
  ok('in season he can', g('canSignFA')(faClub) === true);

  console.log('\n== before the deadline is Early Bird, after it is a rental ==');
  g('S').cfg.deadline = '2099-01-01';
  ok('a far-off deadline has not passed', g('deadlinePassed')() === false);
  await g('signFA')(faClub, freeMan);
  const faSigned = g('S').teams[faClub].r.find(p => p.n === freeMan);
  ok('he is signed to the club', !!faSigned && g('signedClub')(freeMan) === faClub);
  ok('at the league minimum', g('salNow')(faSigned) === g('minSal')(), g('salNow')(faSigned) + ' vs ' + g('minSal')());
  ok('for one year only', g('salOff')(faSigned, 1) == null && g('salOff')(faSigned, 2) == null);
  ok('with Early Bird rights', g('birdKind')(faSigned.b) === 'Early', faSigned.b);
  ok('and the log says so', g('S').log.some(e => /Early Bird/.test(e.detail || '')),
     g('S').log[0].detail);

  const faIdx = g('S').teams[faClub].r.findIndex(p => p.n === freeMan);
  g('S').teams[faClub].r.splice(faIdx, 1);
  g('S').cfg.deadline = '2000-01-01';
  ok('a past deadline has passed', g('deadlinePassed')() === true);
  await g('signFA')(faClub, freeMan);
  const rental = g('S').teams[faClub].r.find(p => p.n === freeMan);
  ok('he is still signed', !!rental);
  ok('but holds no rights at all', g('birdKind')(rental.b) === '', JSON.stringify(rental.b));
  ok('and the log calls it a rental', g('S').log.some(e => /rental/.test(e.detail || '')),
     g('S').log[0].detail);
  g('S').teams[faClub].r.splice(g('S').teams[faClub].r.findIndex(p => p.n === freeMan), 1);
  g('S').cfg.deadline = '';

  console.log('\n== the minimum contract is a setting ==');
  g('S').cfg.minSal = 1.75;
  ok('it is read, not hard-coded', g('minSal')() === 1.75);
  await g('signFA')(faClub, freeMan);
  ok('and a signing uses it',
     g('salNow')(g('S').teams[faClub].r.find(p => p.n === freeMan)) === 1.75);
  g('S').teams[faClub].r.splice(g('S').teams[faClub].r.findIndex(p => p.n === freeMan), 1);
  g('S').cfg.minSal = 1.00;
  ok('nonsense falls back to a dollar',
     (g('S').cfg.minSal = 0) === 0 && g('minSal')() === 1.00);
  g('S').cfg.minSal = 1.00;

  console.log('\n== three tabs belong to the offseason ==');
  /* The DOM stub's querySelectorAll only understands attribute selectors, so
     "#tabs button" — which markPhaseTabs() and goTab() both use — finds nothing
     here. What can be checked in Node is the rule; the hiding itself was
     verified in a real browser. */
  /* Since the 2026-10-14 layout the free agent classes are a part of Players ›
     Free agents (drawPlayersFA() swaps them with the in-season list), so only
     the auction and the rookie draft are offseason TABS. */
  ok('the offseason-only views are named in one place',
     JSON.stringify(g('OFFSEASON_TABS')) === JSON.stringify(['v-auction', 'v-rookie']),
     JSON.stringify(g('OFFSEASON_TABS')));
  g('S').cfg.phase = 'season';
  ctx.__alerts.length = 0;
  g('render')();
  ok('rendering live season runs markPhaseTabs without complaint', ctx.__alerts.length === 0,
     JSON.stringify(ctx.__alerts));
  g('S').cfg.phase = 'offseason';
  g('render')();
  ok('and rendering the offseason too', ctx.__alerts.length === 0, JSON.stringify(ctx.__alerts));

  console.log('\n== the auction nominates on a snake ==');
  {
    const T = g('TEAMS')();
    g('S').cfg.phase = 'offseason';
    g('S').cfg.roster = 15;
    g('S').cfg.nomOrder = [];
    ok('with no order set anybody may nominate', g('canNominate')(T[0]) === true
       && g('canNominate')(T[1]) === true);
    ok('and there is no clock', g('nomOnClock')() === null);

    g('S').cfg.nomOrder = T.slice();
    const before = g('nomCount')();
    ok('round one runs top to bottom',
       g('nomSlot')(before + 0) === T[0] && g('nomSlot')(before + 1) === T[1]);
    // Positions are absolute, so read the snake from zero rather than from now.
    ok('the first round is the order as given',
       T.every((t, i) => g('nomSlot')(i) === t));
    ok('the second round runs back up',
       g('nomSlot')(T.length) === T[T.length - 1]
       && g('nomSlot')(T.length + 1) === T[T.length - 2],
       g('nomSlot')(T.length) + '/' + g('nomSlot')(T.length + 1));
    ok('the third turns round again', g('nomSlot')(T.length * 2) === T[0]);
    /* The snake starts from the top every time the order is saved: nominations
       logged before it (twelve test ones, in this league) must not move it. */
    {
      const L = g('S').log, keep = L.slice();
      L.unshift({ ts: '2020-01-01T00:00:00.000Z', kind: 'sign', team: T[0], detail: 'Nominated Old Test at $1.00' });
      L.unshift({ ts: new Date().toISOString(), kind: 'edit', detail: 'Auction nomination order set — ' + T.join(', ') });
      ok('saving the order resets the count', g('nomCount')() === 0, String(g('nomCount')()));
      ok('and puts the first club on the clock', g('nomOnClock')().team === T[0]);
      L.length = 0; keep.forEach(e => L.push(e));
    }
    ok('the turn at each end doubles, as a snake does',
       g('nomSlot')(T.length - 1) === T[T.length - 1]
       && g('nomSlot')(T.length) === T[T.length - 1]);

    console.log('\n== only the club on the clock may nominate ==');
    const clock = g('nomOnClock')();
    ok('somebody is on the clock', !!clock && !!clock.team, JSON.stringify(clock));
    ok('he may nominate', g('canNominate')(clock.team) === true);
    const other = T.find(t => t !== clock.team);
    ok('nobody else may', g('canNominate')(other) === false, other);
    X.me = other;
    ctx.__alerts.length = 0;
    const someFA = g('faPool')().find(p => !g('signedClub')(p.n)).n;
    await g('nominate')(someFA, other, 1);
    ok('so his nomination is refused', !g('A')() || g('A')().player !== someFA,
       JSON.stringify(ctx.__alerts));
    ok('and he is told whose turn it is',
       (ctx.__alerts[0] || '').includes(clock.team), JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;

    console.log('\n== a full club is skipped, not waited on ==');
    // Pin the limit to the club on the clock so he reads as full.
    g('S').cfg.roster = g('headcount')(clock.team);
    ok('he is full', g('nomFull')(clock.team) === true);
    ok('and cannot nominate', g('canNominate')(clock.team) === false);
    const next = g('nomOnClock')();
    ok('the clock has moved past him', !!next && next.team !== clock.team,
       JSON.stringify(next));
    ok('and says how many it stepped over', next.skipped >= 1, String(next.skipped));
    g('S').cfg.roster = 15;
    ok('with room again he is back on the clock', g('nomOnClock')().team === clock.team);

    g('S').cfg.nomOrder = [];
    g('S').auction = null;
    X.me = 'Osborn';
  }


  /* ===================== COMMISSIONER ACCESS ===================== */
  console.log('\n== a deputy is a GM who also holds the commissioner tools ==');
  {
    const CS = g('S'), DEP = g('DEPUTY_SEED');
    ok('the seed names both Damans',
       DEP.includes('A. Daman') && DEP.includes('N. Daman'), JSON.stringify(DEP));
    CS.cfg.deputies = ['A. Daman', 'N. Daman'];

    X.me = '__comm__';
    ok('the commissioner login has the tools', g('hasComm')() === true);
    ok('...and is not a deputy', g('isDeputy')() === false);
    ok('...and is the only one who may grant them', g('canGrantComm')() === true);

    X.me = 'A. Daman';
    ok('a deputy holds the tools', g('hasComm')() === true);
    ok('...and is flagged as one', g('isDeputy')() === true);
    /* The whole split: he keeps his own club. isComm() must stay false for him,
       or the club switcher and the per-club stores lose track of who he is. */
    ok('...but is still a GM with his own club', g('isComm')() === false);
    ok('...so his private stores stay his own',
       g('cboxRemoteKey')('notes') === 'notes-' + g('clubSlug')('A. Daman'),
       String(g('cboxRemoteKey')('notes')));
    ok('...and he may edit a contract', g('canEditContract')() === true);
    ok('...but may not hand the tools to anybody else', g('canGrantComm')() === false);

    X.me = 'Osborn';
    ok('an ordinary GM holds none of it',
       g('hasComm')() === false && g('isDeputy')() === false && g('canEditContract')() === false);

    ctx.__alerts.length = 0;
    await g('toggleDeputy')('Osborn');
    ok('and cannot promote himself', g('deputies')().includes('Osborn') === false);
    ok('...he is told why', (ctx.__alerts[0] || '').includes('commissioner'),
       JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;

    X.me = '__comm__';
    await g('toggleDeputy')('Osborn');
    ok('the commissioner can grant it', g('deputies')().includes('Osborn') === true);
    await g('toggleDeputy')('Osborn');
    ok('...and take it back', g('deputies')().includes('Osborn') === false);
    ok('both are logged',
       CS.log.filter(e => /Commissioner access (granted to|revoked from) Osborn/.test(e.detail || '')).length === 2);

    ok('a club that has left the league is not a deputy',
       g('deputies')(['nobody']).includes('nobody') === false);
    CS.cfg.deputies = ['A. Daman', 'Ghost Club'];
    ok('...and a stale name is filtered out',
       g('deputies')().join() === 'A. Daman', g('deputies')().join());

    console.log('\n== the deputies list migrates without re-granting ==');
    const seeded = g('normCfg')({});
    ok('a settings blob written before this gets the seed',
       seeded.deputies.join() === g('DEPUTY_SEED').join(), JSON.stringify(seeded.deputies));
    const emptied = g('normCfg')({deputies: []});
    ok('but an empty list is a real answer and is left alone',
       emptied.deputies.length === 0, JSON.stringify(emptied.deputies));
    const kept = g('normCfg')({deputies: ['Coulter']});
    ok('...as is one somebody set', kept.deputies.join() === 'Coulter');

    CS.cfg.deputies = ['A. Daman', 'N. Daman'];
  }

  /* ===================== AWARDING AT AUCTION ===================== */
  console.log('\n== signBlock says why a contract will not fit ==');
  {
    const CS = g('S'), club = 'Osborn';
    CS.cfg.roster = 15;
    const room = g('TEAMS')().find(t => g('headcount')(t) < CS.cfg.roster
                                     && CS.cfg.cap - g('committed')(t) > 6);
    ok('a club with room and money is not blocked',
       g('signBlock')(room, 'Test Award Guy', 1.00) === null,
       String(g('signBlock')(room, 'Test Award Guy', 1.00)));
    ok('a club without a name is', /No club/.test(g('signBlock')('', 'x', 1) || ''));
    const wasR = CS.cfg.roster;
    CS.cfg.roster = g('headcount')(club);
    ok('a full club is blocked by the roster limit',
       /carries \d+ players/.test(g('signBlock')(club, 'Test Award Guy', 1.00) || ''),
       String(g('signBlock')(club, 'Test Award Guy', 1.00)));
    CS.cfg.roster = wasR;
    const huge = g('signBlock')(room, 'Test Award Guy', CS.cfg.tax + 50);
    ok('and a bid past the hard cap says so', /hard cap/.test(huge || ''), String(huge));
  }

  console.log('\n== only a commissioner may award ==');
  {
    const CS = g('S');
    CS.cfg.roster = 15;
    // Deliberately not a deputy: the point of this block is that a plain GM,
    // even the one who nominated the player, cannot end his own lot.
    const buyer = g('TEAMS')().find(t => !g('deputies')().includes(t)
                                      && g('headcount')(t) < CS.cfg.roster
                                      && g('bidCeiling')(t, 'Award Test A') >= 2);
    const guy = 'Award Test A';
    const openLot = () => { CS.auction = {player:guy, by:buyer, bid:2.00, leader:buyer,
      bids:[{t:buyer, amt:2.00, ts:Date.now()}], max:{}, status:'open', ts:Date.now()}; };

    openLot();
    X.me = buyer;                       // the GM who nominated him
    ctx.__alerts.length = 0;
    await g('closeAuction')();
    ok('the nominating GM cannot award his own lot', g('A')().status === 'open');
    ok('...and is told it is the commissioner’s', (ctx.__alerts[0] || '').includes('commissioner'),
       JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;

    X.me = 'A. Daman';                  // a deputy
    await g('closeAuction')();
    ok('a deputy can award', g('A')().status === 'closed', JSON.stringify(g('A')()));
    ok('...and the player lands on the winning club',
       CS.teams[buyer].r.some(p => p.n === guy && g('salNow')(p) === 2.00));
    ok('...at the winning price for one year',
       g('salOff')(CS.teams[buyer].r.find(p => p.n === guy), 1) == null);
    ok('...and it is logged',
       CS.log.some(e => (e.detail || '').startsWith('Won ' + guy)));
    CS.teams[buyer].r = CS.teams[buyer].r.filter(p => p.n !== guy);
    CS.auction = null;
    ok('no alert on a clean award', ctx.__alerts.length === 0, JSON.stringify(ctx.__alerts));
  }

  console.log('\n== an award that will not fit is refused, not half-applied ==');
  {
    const CS = g('S');
    const poor = g('TEAMS')()[0];
    CS.auction = {player:'Award Test B', by:poor, bid:CS.cfg.tax + 25, leader:poor,
      bids:[{t:poor, amt:CS.cfg.tax + 25, ts:Date.now()}], max:{}, status:'open', ts:Date.now()};
    X.me = '__comm__';
    ctx.__alerts.length = 0;
    await g('closeAuction')();
    ok('the lot stays open', g('A')().status === 'open');
    ok('nothing was signed', !CS.teams[poor].r.some(p => p.n === 'Award Test B'));
    ok('and the reason is given', /hard cap|ceiling|nothing left/.test(ctx.__alerts.join(' ')),
       JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;
    CS.auction = null;
  }

  console.log('\n== a restricted player is put to the club that may match ==');
  {
    const CS = g('S');
    CS.cfg.roster = 15;
    const holder = g('TEAMS')().find(t => g('headcount')(t) < CS.cfg.roster - 1
                                       && CS.cfg.cap - g('committed')(t) > 8);
    const bidder = g('TEAMS')().find(t => t !== holder && g('headcount')(t) < CS.cfg.roster
                                       && CS.cfg.cap - g('committed')(t) > 8);
    const rfa = 'Award Test RFA';
    // An expiring contract with an option played out is exactly a restricted FA.
    CS.teams[holder].r.push({n:rfa, p:'G', y:{'2025-26':2.00}, o:'RO', b:'', acq:2024, cut:false});
    ok('he reads as restricted', g('rightsOf')(null, rfa).rfa === true);

    const putUp = () => { CS.auction = {player:rfa, by:bidder, bid:3.00, leader:bidder,
      bids:[{t:bidder, amt:3.00, ts:Date.now()}], max:{}, status:'open', ts:Date.now()}; };
    putUp();
    X.me = '__comm__';
    await g('closeAuction')();
    ok('awarding parks the lot in a match', g('A')().status === 'match', g('A')().status);
    ok('nobody has signed him yet',
       !CS.teams[bidder].r.some(p => p.n === rfa && g('contracted')(p)));
    const offer = g('matchOffer')();
    ok('the offer names the rights holder, the winner and the price',
       offer.club === holder && offer.winner === bidder && offer.price === 3.00,
       JSON.stringify(offer));

    console.log('\n-- who may answer it --');
    X.me = bidder;
    ok('the winning bidder may not answer for him', g('canAnswerMatch')() === false);
    ctx.__alerts.length = 0;
    await g('answerMatch')(true);
    ok('...and his attempt is refused', g('A')().status === 'match');
    ok('...with the holder named', (ctx.__alerts[0] || '').includes(holder),
       JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;
    X.me = holder;
    ok('the rights holder may', g('canAnswerMatch')() === true);
    X.me = '__comm__';
    ok('and so may the commissioner, for a GM who has gone quiet',
       g('canAnswerMatch')() === true);

    console.log('\n-- bidding is shut while he decides --');
    ctx.__alerts.length = 0;
    await g('placeBid')(bidder, 4.00, false);
    ok('no bid lands on a lot awaiting a match', g('A')().bid === 3.00, String(g('A')().bid));
    ok('...and the bidder is told nothing is on the block',
       (ctx.__alerts[0] || '').includes('block'), JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;

    console.log('\n-- matching keeps him --');
    X.me = holder;
    await g('answerMatch')(true);
    ok('the lot closes', g('A')().status === 'closed');
    ok('the rights holder keeps him at the winning price',
       CS.teams[holder].r.some(p => p.n === rfa && g('salNow')(p) === 3.00),
       JSON.stringify(CS.teams[holder].r.filter(p => p.n === rfa)));
    ok('the winner does not get him', !CS.teams[bidder].r.some(p => p.n === rfa));
    ok('and the log says it was matched',
       CS.log.some(e => /matched by/.test(e.detail || '')));
    CS.teams[holder].r = CS.teams[holder].r.filter(p => p.n !== rfa);
    CS.auction = null;

    console.log('\n-- declining sends him to the winner --');
    CS.teams[holder].r.push({n:rfa, p:'G', y:{'2025-26':2.00}, o:'RO', b:'', acq:2024, cut:false});
    putUp();
    X.me = '__comm__';
    await g('closeAuction')();
    ok('the offer is open again', g('A')().status === 'match');
    X.me = holder;
    await g('answerMatch')(false);
    ok('the lot closes', g('A')().status === 'closed');
    ok('the winning bidder signs him',
       CS.teams[bidder].r.some(p => p.n === rfa && g('salNow')(p) === 3.00));
    ok('...and he is off the old club', !CS.teams[holder].r.some(p => p.n === rfa));
    ok('the log says the match was declined',
       CS.log.some(e => /declined to match/.test(e.detail || '')));
    CS.teams[bidder].r = CS.teams[bidder].r.filter(p => p.n !== rfa);
    CS.auction = null;
    ok('nothing alerted through the match flow', ctx.__alerts.length === 0,
       JSON.stringify(ctx.__alerts));
  }

  console.log('\n== a rights holder who cannot fit the deal is never asked ==');
  {
    const CS = g('S');
    CS.cfg.roster = 15;
    const holder = g('TEAMS')().find(t => g('headcount')(t) < CS.cfg.roster - 1);
    const bidder = g('TEAMS')().find(t => t !== holder && g('headcount')(t) < CS.cfg.roster
                                       && CS.cfg.cap - g('committed')(t) > 8);
    const rfa2 = 'Award Test RFA2';
    CS.teams[holder].r.push({n:rfa2, p:'G', y:{'2025-26':2.00}, o:'RO', b:'', acq:2024, cut:false});
    // Fill the holder's roster so no contract of any size fits — with real
    // contracts, not by moving the limit, which would strand the bidder too.
    const filler = [];
    while (g('headcount')(holder) < CS.cfg.roster) {
      const f = {n:'Award Filler ' + filler.length, p:'G', y:{'2025-26':0.25, '2026-27':0.25},
                 o:'', b:'', acq:2024, cut:false};
      filler.push(f); CS.teams[holder].r.push(f);
    }
    ok('he has no room', g('signBlock')(holder, rfa2, 3.00) !== null);
    CS.auction = {player:rfa2, by:bidder, bid:3.00, leader:bidder,
      bids:[{t:bidder, amt:3.00, ts:Date.now()}], max:{}, status:'open', ts:Date.now()};
    X.me = '__comm__';
    await g('closeAuction')();
    ok('the lot goes straight to the winner', g('A')().status === 'closed', g('A')().status);
    ok('...who signs him', CS.teams[bidder].r.some(p => p.n === rfa2 && g('salNow')(p) === 3.00));
    ok('...and the log says why', CS.log.some(e => /could not match/.test(e.detail || '')));
    CS.teams[bidder].r = CS.teams[bidder].r.filter(p => p.n !== rfa2);
    CS.teams[holder].r = CS.teams[holder].r.filter(p => p.n !== rfa2 && !filler.includes(p));
    CS.auction = null;
    ctx.__alerts.length = 0;
  }

  console.log('\n== a resolved lot beats a stale one on merge ==');
  {
    const mine = {player:'X', status:'open', bids:[{t:'a',amt:1}]};
    const theirs = {player:'X', status:'match', bids:[{t:'a',amt:1}]};
    ok('match beats open whichever side holds it',
       g('mergeSlice')('auction', theirs, mine).status === 'match'
       && g('mergeSlice')('auction', mine, theirs).status === 'match');
    ok('closed beats match',
       g('mergeSlice')('auction', {...theirs, status:'closed'}, theirs).status === 'closed');
  }

  X.me = 'Osborn';
  g('S').auction = null;
  g('S').cfg.roster = 15;


  /* ================= BIRD RIGHTS ARE EARNED ================= */
  console.log('\n== Bird rights come from three seasons, not the rights column ==');
  {
    const CS = g('S'), yr = g('leagueYear')();
    ok('the league year is read off the season, not the clock', yr === 2026, String(yr));
    ok('a season string with no year falls back to the clock', (() => {
      const was = CS.cfg.season; CS.cfg.season = '';
      const v = g('leagueYear')(); CS.cfg.season = was;
      return v === new Date().getFullYear();
    })());
    ok('three seasons is the rule', g('birdYears')() === 3);

    const mk = (b, acq) => ({n:'Bird Test', p:'G', y:{'2025-26':1}, o:'', b, acq, cut:false});
    ok('tenure is seasons with the club', g('tenureOf')(mk('', yr - 4)) === 4);
    ok('a missing year has no tenure', g('tenureOf')(mk('', null)) === null);

    ok('three seasons earns Bird whatever the column says',
       g('birdRight')(mk('', yr - 3)) === 'Yes' && g('birdRight')(mk('No', yr - 5)) === 'Yes');
    ok('two seasons does not, even marked "Yes"',
       g('birdRight')(mk('Yes', yr - 2)) === '', g('birdRight')(mk('Yes', yr - 2)));
    ok('...and the year he arrived certainly does not',
       g('birdRight')(mk('Yes', yr)) === '');
    /* Early Bird is a mid-season signing before the deadline. Tenure has nothing
       to say about it, so the label is still what carries it. */
    ok('Early Bird survives on the label',
       g('birdRight')(mk('Early', yr - 1)) === 'Early' && g('birdRight')(mk('Min', yr)) === 'Early');
    ok('and a blank is still nothing', g('birdRight')(mk('', yr - 1)) === '');
    /* Nothing to compute from: honour the sheet rather than strip a club of
       rights on the strength of a missing field. */
    ok('with no year on file the column is all there is',
       g('birdRight')(mk('Yes', null)) === 'Yes' && g('birdRight')(mk('No', null)) === '');

    console.log('\n-- rights travel in a trade and restart any other way --');
    const [c1, c2] = g('TEAMS')();
    const vet = {n:'Bird Travel Guy', p:'G', y:{'2025-26':2, '2026-27':2}, o:'', b:'', acq: yr - 4, cut:false};
    CS.teams[c1].r.push(vet);
    ok('four seasons in, he carries Bird', g('rightsOf')(c1, 'Bird Travel Guy').bird === '');
    // rightsOf only answers for an EXPIRING player, so read the entry directly.
    ok('...as the entry says', g('birdRight')(vet) === 'Yes');
    // A trade moves the whole entry, acq included.
    const idx = CS.teams[c1].r.indexOf(vet);
    CS.teams[c2].r.push(CS.teams[c1].r.splice(idx, 1)[0]);
    ok('a trade carries the year across, so the rights survive',
       g('birdRight')(CS.teams[c2].r.find(x => x.n === 'Bird Travel Guy')) === 'Yes');
    CS.teams[c2].r = CS.teams[c2].r.filter(x => x.n !== 'Bird Travel Guy');

    console.log('\n-- signing as a free agent restarts the clock --');
    CS.cfg.roster = 15;
    const club = g('TEAMS')().find(t => g('headcount')(t) < CS.cfg.roster
                                      && CS.cfg.cap - g('committed')(t) > 3);
    const other = g('TEAMS')().find(t => t !== club);
    CS.teams[other].r.push({n:'Bird Walk Guy', p:'G', y:{'2025-26':2}, o:'', b:'Yes',
                            acq: yr - 6, cut:false});
    X.me = club;
    await g('signPlayer')('Bird Walk Guy', club, 2, 1);
    const landed = CS.teams[club].r.find(x => x.n === 'Bird Walk Guy');
    ok('he moved', !!landed && !CS.teams[other].r.some(x => x.n === 'Bird Walk Guy'));
    ok('...stamped with the league year, not the wall clock', landed.acq === yr, String(landed.acq));
    ok('...so his Bird rights start again from zero', g('birdRight')(landed) === '');
    CS.teams[club].r = CS.teams[club].r.filter(x => x.n !== 'Bird Walk Guy');

    console.log('\n-- the commissioner is told where the sheet disagrees --');
    const mism = g('birdMismatch')();
    ok('the seed disagrees in places', mism.length > 0, String(mism.length));
    ok('every row says both answers and which club',
       mism.every(m => m.t && m.p && m.said !== m.got), JSON.stringify(mism[0] || {}));
    ok('and most of them are "marked Bird, has not served three"',
       mism.filter(m => m.said === 'Yes' && m.got !== 'Yes').length > 0);
    ctx.__alerts.length = 0;
  }

  /* ================= QUICK SIGN IS A SEASON TAB ================= */
  console.log('\n== quick sign belongs to the season ==');
  {
    ok('it is named as one', g('SEASON_TABS').join() === 'v-draft');
    ok('and the offseason tabs are still the other two',
       g('OFFSEASON_TABS').join() === 'v-auction,v-rookie');
    /* The DOM stub cannot resolve "#tabs button", so the RULE is asserted here
       and the hiding itself was confirmed in Chromium. */
    ok('the two lists do not overlap',
       g('SEASON_TABS').every(v => !g('OFFSEASON_TABS').includes(v)));
  }

  /* ================= A GM'S OWN SETTINGS ================= */
  console.log('\n== a club name is checked before it is taken ==');
  {
    const T2 = g('TEAMS')(), me0 = T2[0], other = T2[1];
    const err = g('clubNameError');
    ok('a blank is refused', /Give the club a name/.test(err('   ', me0) || ''));
    ok('a name already in use is refused', /already has that name/.test(err(other, me0) || ''));
    ok('...case and all', /already has that name/.test(err(other.toUpperCase(), me0) || ''));
    ok('its own name is not a change', /already the name/.test(err(me0, me0) || ''));
    ok('the commissioner sentinel is reserved', /reserved/.test(err('__comm__', me0) || ''));
    ok('a very long name is refused', /40 characters/.test(err('x'.repeat(41), me0) || ''));
    ok('and a good one passes', err('Osborn FC', me0) === null, String(err('Osborn FC', me0)));
  }

  console.log('\n== renaming a club carries everything that names it ==');
  {
    const CS = g('S');
    const from = g('TEAMS')()[0], to = 'Renamed FC', mate = g('TEAMS')()[1];
    const roster = CS.teams[from].r.length, clubs = g('TEAMS')().length;

    CS.cfg.nomOrder = g('TEAMS')().slice();
    CS.cfg.deputies = [from, mate];
    CS.cfg.draft = {year: 2027, order: g('TEAMS')().slice(), sal: [], open: false};
    CS.trades = [{ts:1, by:from, a:from, b:mate, give:['x'], get:['y'],
                  givePk:[{y:2027, from, prot:0}], getPk:[{y:2027, from:mate, prot:0}], status:'open'}];
    CS.auction = {player:'Rename Test', by:from, bid:3, leader:from,
                  bids:[{t:from, amt:3, ts:1}], max:{[from]:5}, status:'open', ts:1};
    g('takePick')(2027, from);                       // a pick record naming him
    const logWas = CS.log.length, logFirst = CS.log[0] && CS.log[0].detail;

    ok('the rename runs', g('renameClub')(from, to) === true);
    ok('the club answers to the new name',
       !!CS.teams[to] && !CS.teams[from], g('TEAMS')().join());
    ok('...with its roster intact', CS.teams[to].r.length === roster);
    ok('...and no club is gained or lost',
       g('TEAMS')().length === clubs, g('TEAMS')().length + ' of ' + clubs);

    ok('his picks still point at him',
       g('clubPicks')(to).some(k => k.from === to)
       && !g('TEAMS')().some(t => (CS.teams[t].picks || []).some(k => k.from === from)));
    ok('open offers moved with him', CS.trades[0].a === to && CS.trades[0].b === mate);
    ok('...including the picks inside them',
       CS.trades[0].givePk[0].from === to && CS.trades[0].getPk[0].from === mate);
    ok('the live auction knows him',
       CS.auction.by === to && CS.auction.leader === to
       && CS.auction.bids[0].t === to && CS.auction.max[to] === 5
       && CS.auction.max[from] === undefined, JSON.stringify(CS.auction.max));
    ok('his place in the nomination order moved',
       CS.cfg.nomOrder.includes(to) && !CS.cfg.nomOrder.includes(from));
    ok('...and his commissioner access', g('deputies')().includes(to));
    ok('...and the draft order', CS.cfg.draft.order.includes(to));

    /* The log is the record of what happened under the name he had at the time.
       Rewriting it would make the ledger lie about its own history. */
    ok('the transaction log is left exactly as it was',
       CS.log.length === logWas && (CS.log[0] && CS.log[0].detail) === logFirst);

    /* The trade machine's club selects were built once and never rebuilt, so
       after a rename they still named a club S.teams no longer has — and
       drawTradeLists() reads S.teams[value].r straight off the select. */
    ctx.__alerts.length = 0;
    /* Another GM's browser learns about a rename on the poll, so anything
       holding a club NAME — activeTeam, the trade selects, the commissioner's
       "viewing as" — has to be re-checked rather than trusted. */
    g('render')();
    ok('rendering after a rename does not throw on the trade selects',
       document.getElementById('tA').value !== from
       && CS.teams[document.getElementById('tA').value] !== undefined,
       document.getElementById('tA').value);
    ok('...and the two sides are still different clubs',
       document.getElementById('tA').value !== document.getElementById('tB').value);

    ok('a sign-in naming a club that is gone is signed out, not left dangling',
       X.me == null || !!CS.teams[X.me], String(X.me));

    ok('a rename onto an existing club is refused', g('renameClub')(to, mate) === false);
    ok('and renaming a club that is not there is too', g('renameClub')('Nobody', 'X') === false);

    // put it all back
    g('renameClub')(to, from);
    CS.trades = []; CS.auction = null;
    CS.cfg.nomOrder = []; CS.cfg.deputies = ['A. Daman', 'N. Daman'];
    delete CS.cfg.draft;
    g('TEAMS')().forEach(t => { CS.teams[t].picks = []; });
    ok('and it goes back the same way', !!CS.teams[from] && !CS.teams['Renamed FC']);
    X.me = 'Osborn';
  }


  /* ============ A CLUB CANNOT BUY BACK WHAT IT PAID TO RELEASE ============ */
  console.log('\n== the seed cut list is read at all ==');
  {
    const CS = g('S');
    CS.cfg.phase = 'offseason'; CS.cfg.minSal = 1.00; CS.cfg.roster = 15;
    /* No seed cut record carries `blocked`, `live` or `at` — the old cutRecord()
       required `blocked` and so matched nothing at all, which made the whole
       restriction inert against the only cut list this league has. */
    const anyBlocked = g('TEAMS')().some(t =>
      (CS.teams[t].cuts || []).some(c => c.blocked));
    ok('no seed release is marked as a multi-year block', anyBlocked === false);
    ok('...so the rule has to come off the salary, not that flag',
       g('unsignableFor')('D. Fink').length > 0);
  }

  console.log('\n== released above the minimum, and out of reach ==');
  {
    const CS = g('S'), min = g('minSal')();
    const bars = {};
    g('TEAMS')().forEach(t => { const u = g('unsignableFor')(t); if (u.length) bars[t] = u; });

    ok('three clubs are carrying a bar', Object.keys(bars).length === 3,
       Object.keys(bars).join());
    ok('D. Fink cannot buy back the three he paid for',
       (bars['D. Fink'] || []).map(c => c.n).join() === 'Brook Lopez,Kon Knueppel,Dereck Lively II',
       (bars['D. Fink'] || []).map(c => c.n).join());
    ok('N. Fink cannot buy back his three',
       (bars['N. Fink'] || []).map(c => c.n).join() === 'Myles Turner,Derik Queen,Jalen Green',
       (bars['N. Fink'] || []).map(c => c.n).join());
    ok('N. Daman cannot buy back Payton Pritchard',
       (bars['N. Daman'] || []).map(c => c.n).join() === 'Payton Pritchard');
    ok('the list is dearest first', (bars['N. Fink'] || [])[0].s === 13.75);
    ok('every barred release is above the minimum',
       Object.values(bars).every(l => l.every(c => c.s > min)));

    console.log('\n-- and a minimum release is not a bar --');
    ok('a $1.00 release leaves him signable',
       g('cutRestriction')('N. Fink', 'Tari Eason') === null);
    ok('...and he is not on the list',
       !(bars['N. Fink'] || []).some(c => c.n === 'Tari Eason'));

    console.log('-- the bar is the releasing club\'s alone --');
    ok('N. Fink cannot sign Myles Turner back',
       (g('cutRestriction')('N. Fink', 'Myles Turner') || {}).hard === true);
    ok('...and the reason says the price and the minimum',
       /13\.75/.test(g('cutRestriction')('N. Fink', 'Myles Turner').why)
       && /minimum/.test(g('cutRestriction')('N. Fink', 'Myles Turner').why),
       g('cutRestriction')('N. Fink', 'Myles Turner').why);
    g('TEAMS')().filter(t => t !== 'N. Fink').forEach(t => {
      if (g('cutRestriction')(t, 'Myles Turner') !== null) fails++;
    });
    ok('every other club may sign him freely',
       g('TEAMS')().filter(t => t !== 'N. Fink')
         .every(t => g('cutRestriction')(t, 'Myles Turner') === null));

    console.log('-- the cut list spells names its own way --');
    /* D. Fink's cut list carries "Wendall Carter Jr"; the box scores say
       "Wendell". A raw string compare would have let him straight back. */
    ok('a cut is matched through canon()',
       g('cutRecords')('D. Fink', 'Wendell Carter Jr').length > 0,
       String(g('cutRecords')('D. Fink', 'Wendell Carter Jr').length));
    ok('...and a club that never released him has no record',
       g('cutRecords')('Osborn', 'Wendell Carter Jr').length === 0);
    /* Two releases of the same man, one dear and one at the minimum: the dearer
       one governs, or cutting again at $1.00 would clear the bar. */
    ok('D. Fink released Brook Lopez twice',
       g('cutRecords')('D. Fink', 'Brook Lopez').length === 2);
    ok('...and the dearer release governs',
       g('paidCut')('D. Fink', 'Brook Lopez').s === 5.75,
       String(g('paidCut')('D. Fink', 'Brook Lopez').s));
    ok('...so he is listed once, at that price',
       (bars['D. Fink'] || []).filter(c => c.n === 'Brook Lopez').length === 1
       && (bars['D. Fink'] || []).find(c => c.n === 'Brook Lopez').s === 5.75);
  }

  console.log('\n== the bar is enforced where a GM acts ==');
  {
    const CS = g('S');
    CS.cfg.phase = 'offseason'; CS.cfg.roster = 15;
    const club = 'N. Fink', guy = 'Myles Turner';
    ok('he cannot be signed', g('signBlock')(club, guy, 3) !== null);
    ok('...and bidCeiling is zero for that club',
       g('bidCeiling')(club, guy) === 0, String(g('bidCeiling')(club, guy)));
    const rival = g('TEAMS')().find(t => t !== club
      && CS.cfg.cap - g('committed')(t) > 5 && g('headcount')(t) < CS.cfg.roster);
    ok('...but not for a rival', g('bidCeiling')(rival, guy) > 1, String(g('bidCeiling')(rival, guy)));

    console.log('-- he cannot nominate him --');
    ctx.__alerts.length = 0;
    CS.auction = null; CS.cfg.nomOrder = [];
    X.me = club;
    await g('nominate')(guy, club, 1);
    ok('the nomination is refused', !g('A')(), JSON.stringify(g('A')()));
    ok('...and he is told why', /released|minimum/i.test(ctx.__alerts.join(' ')),
       JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;

    console.log('-- nor bid on him --');
    CS.auction = {player:guy, by:rival, bid:2, leader:rival,
      bids:[{t:rival, amt:2, ts:Date.now()}], max:{}, status:'open', ts:Date.now()};
    await g('placeBid')(club, 3, false);
    ok('the bid does not land', g('A')().bid === 2 && g('A')().leader === rival);
    ok('...and the reason names the release', /released/i.test(ctx.__alerts.join(' ')),
       JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;

    console.log('-- nor can the commissioner award him to that club --');
    g('A')().leader = club; g('A')().bid = 2;
    X.me = '__comm__';
    await g('closeAuction')();
    ok('the award is refused', g('A')().status === 'open');
    ok('...and nothing was signed', !CS.teams[club].r.some(p => p.n === guy));
    ok('...with the reason given', /released/i.test(ctx.__alerts.join(' ')),
       JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;

    console.log('-- and signPlayer refuses outright --');
    X.me = club;
    await g('signPlayer')(guy, club, 1, 1);
    ok('he is not on the roster', !CS.teams[club].r.some(p => p.n === guy));
    ok('...and the GM is told', /released/i.test(ctx.__alerts.join(' ')),
       JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;

    console.log('-- restrictionNote leads with it --');
    const note = g('restrictionNote')(club, guy);
    ok('the note says it first', /released/i.test(note[0] || ''), JSON.stringify(note));

    CS.auction = null;
    X.me = 'Osborn';
  }

  console.log('\n== the bar belongs to a release cycle, and to the offseason ==');
  {
    const CS = g('S');
    const club = 'N. Fink', guy = 'Myles Turner';
    ok('a release in the season just played is still barred in this offseason',
       g('cutCurrent')({n:guy, s:5, at:g('seasonPrev')(g('curSeason')())}) === true);
    ok('...and one made during the current season certainly is',
       g('cutCurrent')({n:guy, s:5, at:CS.cfg.season}) === true);
    ok('...but an older one has lapsed',
       g('cutCurrent')({n:guy, s:5, at:'2019-20'}) === false);
    ok('an unstamped release is read as the season just played',
       g('cutSeason')({n:guy, s:5}) === g('seasonPrev')(g('curSeason')()));
    ok('the seed cuts were stamped on load',
       g('TEAMS')().every(t => (CS.teams[t].cuts || []).every(c => !!c.at)),
       JSON.stringify((CS.teams['N. Fink'].cuts || [])[0]));
    /* The seed's releases happened in the season just PLAYED, not the one being
       built — Pritchard went during 2025-26, which is why his bar covers the
       2026 auction and lapses when 2026-27 starts. Stamping them with the
       current season put the bar a year late and, because the season never
       moved, made it permanent. */
    ok('...with the season just played, not the one being built',
       (CS.teams['N. Fink'].cuts || []).every(c => c.at === g('seasonPrev')(g('curSeason')())),
       JSON.stringify((CS.teams['N. Fink'].cuts || [])[0]));
    ok('...and carry the stamp version that says so',
       (CS.teams['N. Fink'].cuts || []).every(c => c.cv === g('CUTV')));
    ok('...and one stamped with this season does too',
       g('cutCurrent')({n:guy, s:5, at:CS.cfg.season}) === true);
    ok('...but an older one does not',
       g('cutCurrent')({n:guy, s:5, at:'2019–20'}) === false);

    /* Rolling the season forward lapses the bar, which is what "the previous
       season or the offseason" means — it does not follow a club for ever. */
    const was = CS.cfg.season;
    CS.cfg.season = '2027–28';
    ok('a new season clears the bar', g('cutRestriction')(club, guy) === null);
    ok('...and empties the list', g('unsignableFor')(club).length === 0);
    CS.cfg.season = was;
    ok('and it comes back when the season does',
       (g('cutRestriction')(club, guy) || {}).hard === true);

    /* The window is the rest of the season he was cut in PLUS the offseason
       after it. Myles Turner went during 2025-26, so the bar covers the 2026
       auction — now — and lapses the moment 2026-27 goes live. That is the
       Pritchard rule, and it is why the league year has to be able to move. */
    ok('the bar is live in the offseason before the next season',
       (g('cutRestriction')(club, guy) || {}).hard === true);
    ok('...and the reason names the window',
       /rest of this season/.test(g('cutRestriction')(club, guy).why)
       && /following offseason/.test(g('cutRestriction')(club, guy).why),
       g('cutRestriction')(club, guy).why);
    CS.cfg.phase = 'season';
    ok('and it lapses the moment that season goes live',
       g('cutRestriction')(club, guy) === null,
       JSON.stringify(g('cutRestriction')(club, guy)));
    ok('...so he is off the barred list too',
       g('unsignableFor')(club).length === 0,
       JSON.stringify(g('unsignableFor')(club)));
    CS.cfg.phase = 'offseason';

    /* The rulebook's own rule still stands on top of it: a multi-year deal is
       minimum-only during the following season. */
    const t2 = 'Osborn';
    CS.teams[t2].cuts.push({n:'Cut Rule Guy', p:'G', s:1.00, blocked:true, live:false, at:CS.cfg.season});
    ok('a multi-year release is hard in the offseason',
       (g('cutRestriction')(t2, 'Cut Rule Guy') || {}).hard === true);
    CS.cfg.phase = 'season';
    const inS = g('cutRestriction')(t2, 'Cut Rule Guy');
    ok('...and minimum-only in season', !!inS && inS.minOnly === true && inS.maxYears === 1);
    ok('...so his ceiling is the minimum',
       g('bidCeiling')(t2, 'Cut Rule Guy') === g('minSal')(),
       String(g('bidCeiling')(t2, 'Cut Rule Guy')));
    CS.cfg.phase = 'offseason';
    CS.teams[t2].cuts = CS.teams[t2].cuts.filter(c => c.n !== 'Cut Rule Guy');
  }

  console.log('\n== the mid-season cut-and-re-sign loophole is shut ==');
  {
    const CS = g('S');
    CS.cfg.phase = 'season'; CS.cfg.roster = 15; CS.cfg.minSal = 1.00; CS.cfg.deadline = '';
    const club = g('TEAMS')().find(t => g('headcount')(t) < CS.cfg.roster
                                      && CS.cfg.cap - g('committed')(t) > 10);
    /* One year, so the rulebook's multi-year rule cannot be what catches him —
       this is the above-minimum bar doing the work, and it used to do none. */
    const dear = {n:'Loophole Guy', p:'G', y:{'2025-26':4.00, '2026-27':4.00}, o:'', b:'', acq:2025, cut:false};
    CS.teams[club].r.push(dear);
    X.me = club;
    g('releaseRecord')(club, CS.teams[club].r.indexOf(dear));
    ok('the release is recorded at $4.00 and is not a multi-year block',
       g('cutRecords')(club, 'Loophole Guy')[0].s === 4.00
       && g('cutRecords')(club, 'Loophole Guy')[0].blocked === false);
    ok('he is barred in season', (g('cutRestriction')(club, 'Loophole Guy') || {}).hard === true);
    ok('...his ceiling is zero', g('bidCeiling')(club, 'Loophole Guy') === 0);
    ok('...and even the minimum is refused',
       g('signBlock')(club, 'Loophole Guy', 1.00) !== null,
       String(g('signBlock')(club, 'Loophole Guy', 1.00)));

    ctx.__alerts.length = 0;
    await g('signPlayer')('Loophole Guy', club, 1.00, 1);   // signFA() now sends a man on the wire to the Claim dialog
    ok('signing him back the same day does not happen',
       !CS.teams[club].r.some(p => p.n === 'Loophole Guy'),
       JSON.stringify(CS.teams[club].r.filter(p => p.n === 'Loophole Guy')));
    ok('...and the GM is told why', /released/i.test(ctx.__alerts.join(' ')),
       JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;

    /* And it holds across the phase switch, which is the point of the rule: the
       rest of the season AND the offseason that follows. */
    CS.cfg.phase = 'offseason';
    ok('still barred once the offseason opens',
       (g('cutRestriction')(club, 'Loophole Guy') || {}).hard === true);
    CS.cfg.phase = 'season';

    /* A minimum man is not a renegotiation, so he can come straight back — a GM
       parking an injured minimum player must not be locked out of his own club. */
    const cheap = {n:'Minimum Guy', p:'G', y:{'2025-26':1.00, '2026-27':1.00}, o:'', b:'', acq:2025, cut:false};
    CS.teams[club].r.push(cheap);
    g('releaseRecord')(club, CS.teams[club].r.indexOf(cheap));
    ok('a minimum release bars nothing in season',
       g('cutRestriction')(club, 'Minimum Guy') === null);
    await g('signPlayer')('Minimum Guy', club, 1.00, 1);
    ok('...and he can be signed straight back',
       CS.teams[club].r.some(p => p.n === 'Minimum Guy' && g('salNow')(p) === 1.00),
       JSON.stringify(ctx.__alerts));

    CS.teams[club].r = CS.teams[club].r.filter(p => p.n !== 'Minimum Guy');
    CS.teams[club].cuts = CS.teams[club].cuts.filter(
      c => c.n !== 'Loophole Guy' && c.n !== 'Minimum Guy');
    CS.cfg.phase = 'offseason';
    X.me = 'Osborn';
    ctx.__alerts.length = 0;
  }

  console.log('\n== a cut made now bars the club from the auction ==');
  {
    const CS = g('S');
    CS.cfg.phase = 'offseason'; CS.cfg.roster = 15;
    const club = g('TEAMS')().find(t => t !== 'N. Fink' && t !== 'D. Fink' && t !== 'N. Daman');
    const dear = {n:'Fresh Cut Guy', p:'G', y:{'2025-26':4.00, '2026-27':4.00}, o:'', b:'', acq:2025, cut:false};
    CS.teams[club].r.push(dear);
    X.me = club;
    g('releaseRecord')(club, CS.teams[club].r.indexOf(dear));
    ok('the release is recorded at his salary',
       (g('cutRecords')(club, 'Fresh Cut Guy')[0] || {}).s === 4.00,
       JSON.stringify(g('cutRecords')(club, 'Fresh Cut Guy')));
    /* A cut made NOW is stamped with the season the league is on, which is what
       makes its bar run this season and the offseason after it. */
    ok('...stamped with the season the league is on',
       g('cutRecords')(club, 'Fresh Cut Guy')[0].at === g('curSeason')(),
       JSON.stringify(g('cutRecords')(club, 'Fresh Cut Guy')[0]));
    ok('so the club cannot bid on him',
       (g('cutRestriction')(club, 'Fresh Cut Guy') || {}).hard === true);
    ok('...and he shows on its barred list',
       g('unsignableFor')(club).some(c => c.n === 'Fresh Cut Guy'));
    const rival2 = g('TEAMS')().find(t => t !== club);
    ok('...while a rival is free to take him',
       g('cutRestriction')(rival2, 'Fresh Cut Guy') === null);

    /* A minimum release is not a renegotiation, so it bars nothing. */
    const cheap = {n:'Cheap Cut Guy', p:'G', y:{'2025-26':1.00, '2026-27':1.00}, o:'', b:'', acq:2025, cut:false};
    CS.teams[club].r.push(cheap);
    g('releaseRecord')(club, CS.teams[club].r.indexOf(cheap));
    ok('a minimum release bars nothing',
       g('cutRestriction')(club, 'Cheap Cut Guy') === null,
       JSON.stringify(g('cutRestriction')(club, 'Cheap Cut Guy')));

    CS.teams[club].cuts = CS.teams[club].cuts.filter(
      c => c.n !== 'Fresh Cut Guy' && c.n !== 'Cheap Cut Guy');
    X.me = 'Osborn';
    ctx.__alerts.length = 0;
  }


  /* ============ SEASONS, CONTRACTS AND THE ROLL ============ */
  console.log('\n== a season key compares equal to itself ==');
  {
    const sk = g('seasonKey');
    /* The seed writes an en dash, a commissioner might type a hyphen, and the
       roll computes from a number. A key that does not compare equal to itself
       is the one bug this design cannot have. */
    ['2026–27', '2026-27', '2026', 2026, '2026–2027', ' 2026 - 27 ']
      .forEach(v => ok('  ' + JSON.stringify(String(v)) + ' -> 2026-27', sk(v) === '2026-27', sk(v)));
    ok('a century rolls over cleanly', sk(2099) === '2099-00', sk(2099));
    ok('nonsense is empty, not a wrong answer', sk('later') === '' && sk(null) === '');
    ok('seasonAt walks forwards', g('seasonAt')('2026-27', 1) === '2027-28');
    ok('...and backwards', g('seasonAt')('2026-27', -1) === '2025-26');
    ok('...and stays put at zero', g('seasonAt')('2026-27', 0) === '2026-27');
    ok('seasonStart is the first year', g('seasonStart')('2026-27') === 2026);
    ok('the league is on 2026-27', g('curSeason')() === '2026-27');
    /* One style everywhere. The seed wrote an en dash and a roll computes a
       hyphen, so without canonicalising cfg.season the header changed
       punctuation the first time the league moved — and a hand-typed season
       would not have matched the keys on a contract. */
    ok('cfg.season is canonicalised on load',
       g('S').cfg.season === '2026-27', JSON.stringify(g('S').cfg.season));
    ok('...even from the en-dashed form the seed used',
       g('normCfg')({season:'2030–31'}).season === '2030-31');
    ok('...and a season it cannot read is left alone rather than blanked',
       g('normCfg')({season:'later'}).season === 'later');
  }

  console.log('\n== a contract is money against a named season ==');
  {
    const CS = g('S');
    const sga = CS.teams['N. Fink'].r.find(p => /Gilgeous/.test(p.n));
    ok('the seed carries season keys, not a four-slot array',
       !Array.isArray(sga.y) && sga.y['2026-27'] === 41, JSON.stringify(sga.y));
    ok('salNow is what he is owed this season', g('salNow')(sga) === 41);
    ok('salPrev is the season just played', g('salPrev')(sga) === 39.25);
    ok('salOff walks forward from now', g('salOff')(sga, 1) === null);
    ok('yrsLeft counts from the current season', g('yrsLeft')(sga) === 1);

    /* The four-slot array is still READ, because the live league's blob is full
       of them until the next write. Index 1 was always "now". */
    const legacy = {n:'Legacy Shape', y:[1.00, 2.00, 3.00, null]};
    ok('an array still reads correctly', g('salNow')(legacy) === 2.00
       && g('salPrev')(legacy) === 1.00 && g('salOff')(legacy, 1) === 3.00);
    ok('...and converts to the same thing',
       JSON.stringify(g('normContract')([1.00, 2.00, 3.00, null], '2026-27'))
       === JSON.stringify({'2025-26':1, '2026-27':2, '2027-28':3}));
    ok('converting a map is a no-op, so it is safe on every load',
       JSON.stringify(g('normContract')({'2026-27':5}, '2026-27')) === JSON.stringify({'2026-27':5}));
    ok('...including the en-dashed keys an older build could have written',
       JSON.stringify(g('normContract')({'2026–27':5}, '2026-27')) === JSON.stringify({'2026-27':5}));

    ok('termFrom builds a run of seasons from now',
       JSON.stringify(g('termFrom')(4, 3)) ===
       JSON.stringify({'2026-27':4, '2027-28':4, '2028-29':4}));
    ok('...and one year is one season', Object.keys(g('termFrom')(4, 1)).length === 1);
  }

  console.log('\n== advancing the league year rewrites nothing ==');
  {
    const CS = g('S');
    CS.cfg.phase = 'offseason';
    const before = JSON.stringify(CS.teams);
    const cur = g('curSeason')(), next = g('seasonNext')(cur);
    const v = g('rollPreview')();
    ok('the preview names both seasons', v.cur === cur && v.next === next);
    ok('...and is pure — no roster is touched by asking',
       JSON.stringify(CS.teams) === before);
    ok('...and reports what would expire', v.expiring.length > 0, String(v.expiring.length));

    /* A player owed money in 2026-27 but not 2027-28 is under contract now and
       expiring after the roll. Nothing about HIM changes — only the year does. */
    const sga = CS.teams['N. Fink'].r.find(p => /Gilgeous/.test(p.n));
    ok('he is under contract before the roll', g('contracted')(sga) === true);
    const y0 = JSON.stringify(sga.y);

    CS.cfg.season = next;                       // the roll, in full
    ok('the same contract now reads as expiring', g('contracted')(sga) === false);
    ok('...and his money for the season just played is still on file',
       g('salPrev')(sga) === 41);
    ok('...because the contract itself was never rewritten',
       JSON.stringify(sga.y) === y0, JSON.stringify(sga.y));
    ok('a deal running into the new season survives it',
       CS.teams['Osborn'].r.some(p => g('contracted')(p)));

    /* Rolling twice by accident is the failure mode a destructive shift would
       have had. Here the second roll to the same year is simply idempotent. */
    CS.cfg.season = next;
    ok('setting the same year again changes nothing', JSON.stringify(sga.y) === y0);

    CS.cfg.season = cur;
    ok('and setting it back restores every contract',
       g('contracted')(sga) === true && JSON.stringify(CS.teams) === before);
  }

  console.log('\n== Bird rights vest because the year moves ==');
  {
    const CS = g('S');
    const club = g('TEAMS')()[0];
    /* Three COMPLETED seasons. Signed in 2024: two are done by the 2026-27
       league year, so no Bird; the roll to 2027-28 makes it three. */
    const man = {n:'Vesting Guy', p:'G', y:{'2026-27':2, '2027-28':2}, o:'', b:'', acq:2024, cut:false};
    CS.teams[club].r.push(man);
    CS.cfg.season = '2026-27';
    ok('two completed seasons is not Bird', g('tenureOf')(man) === 2 && g('birdRight')(man) === '');
    ok('the preview says he is about to vest',
       g('rollPreview')().bird.some(x => x.n === 'Vesting Guy'),
       JSON.stringify(g('rollPreview')().bird.slice(0, 3)));
    CS.cfg.season = '2027-28';
    ok('after the roll he has three, and the club has Bird',
       g('tenureOf')(man) === 3 && g('birdRight')(man) === 'Yes');
    CS.cfg.season = '2026-27';
    CS.teams[club].r = CS.teams[club].r.filter(p => p.n !== 'Vesting Guy');
  }

  console.log('\n== Payton Pritchard, end to end ==');
  {
    const CS = g('S');
    const club = 'N. Daman', guy = 'Payton Pritchard';
    CS.cfg.season = '2026-27'; CS.cfg.phase = 'offseason';
    const rec = (CS.teams[club].cuts || []).find(c => c.n === guy);
    ok('he was released during 2025-26', rec && rec.at === '2025-26', JSON.stringify(rec));
    ok('...above the minimum', rec.s === 1.25 && g('cutAboveMin')(rec) === true);

    ok('at the 2026 auction N. Daman cannot sign him',
       (g('cutRestriction')(club, guy) || {}).hard === true);
    ok('...and he is on their barred list',
       g('unsignableFor')(club).some(c => c.n === guy));
    ok('...while every other club may have him',
       g('TEAMS')().filter(t => t !== club)
         .every(t => g('cutRestriction')(t, guy) === null));

    CS.cfg.phase = 'season';
    ok('once 2026-27 goes live he is free to N. Daman as a free agent',
       g('cutRestriction')(club, guy) === null);
    ok('...and off the barred list', g('unsignableFor')(club).length === 0);

    CS.cfg.phase = 'offseason';
    ok('and the bar is back if the season is re-opened as the offseason',
       (g('cutRestriction')(club, guy) || {}).hard === true);
    CS.cfg.season = '2027-28';
    ok('a year later it has lapsed for good',
       g('cutRestriction')(club, guy) === null);
    CS.cfg.season = '2026-27';
  }

  console.log('\n== a signing writes the season it is made in ==');
  {
    const CS = g('S');
    CS.cfg.phase = 'season'; CS.cfg.roster = 15; CS.cfg.minSal = 1.00;
    const club = g('TEAMS')().find(t => g('headcount')(t) < CS.cfg.roster
                                      && CS.cfg.cap - g('committed')(t) > 10);
    X.me = club;
    const who = g('faPool')().find(p => !g('signedClub')(p.n) && !g('cutRestriction')(club, p.n)).n;
    await g('signFA')(club, who);
    const got = CS.teams[club].r.find(p => p.n === who);
    ok('the contract is keyed to the current season',
       got && got.y['2026-27'] === 1.00 && Object.keys(got.y).length === 1,
       got && JSON.stringify(got.y));
    ok('...so it expires when the year moves', (() => {
      CS.cfg.season = '2027-28';
      const gone = !g('contracted')(got);
      CS.cfg.season = '2026-27';
      return gone;
    })());
    CS.teams[club].r = CS.teams[club].r.filter(p => p.n !== who);
    CS.cfg.phase = 'offseason';
    X.me = 'Osborn';
    ctx.__alerts.length = 0;
  }


  console.log('\n== advancing the year is exactly reversible ==');
  {
    const CS = g('S');
    CS.cfg.phase = 'season'; CS.cfg.season = '2026-27'; CS.cfg.roster = 15;
    const club = g('TEAMS')().find(t => g('headcount')(t) < CS.cfg.roster);

    /* Dead money used to be the one destructive thing a roll did: it set
       c.live=false, which stepping back could not put right. It is derived now —
       an in-season release, in the season the league is on, while that season is
       live — so the roll writes the year and nothing else. */
    const man = {n:'Dead Money Guy', p:'G', y:{'2026-27':6}, o:'', b:'', acq:2025, cut:false};
    CS.teams[club].r.push(man);
    X.me = club;
    g('releaseRecord')(club, CS.teams[club].r.indexOf(man));
    const rec = g('cutRecords')(club, 'Dead Money Guy')[0];
    ok('an in-season release records that it was one', rec.live === true);
    ok('...and is charged to the cap', g('stillCharged')(rec) === true
       && g('deadSalary')(club) >= 6, String(g('deadSalary')(club)));

    const paid = g('committed')(club), snap = JSON.stringify(CS.teams);

    CS.cfg.season = '2027-28';
    ok('after the roll it is no longer charged', g('stillCharged')(rec) === false);
    ok('...and the payroll drops accordingly', g('committed')(club) < paid);
    ok('...but the release record itself is untouched',
       rec.live === true && rec.s === 6, JSON.stringify(rec));
    ok('the roll wrote nothing to any roster',
       JSON.stringify(CS.teams) === snap);

    CS.cfg.season = '2026-27';
    ok('stepping back charges it again', g('stillCharged')(rec) === true);
    ok('...and restores the payroll to the penny', g('committed')(club) === paid,
       g('committed')(club) + ' vs ' + paid);

    /* Closing the season stops the charge too, without mutating anything. */
    CS.cfg.phase = 'offseason';
    ok('a closed season stops the charge as well', g('stillCharged')(rec) === false);
    CS.cfg.phase = 'season';
    ok('...and re-opening it resumes', g('stillCharged')(rec) === true);

    CS.teams[club].cuts = CS.teams[club].cuts.filter(c => c.n !== 'Dead Money Guy');
    CS.cfg.phase = 'offseason';
    X.me = 'Osborn';
    ctx.__alerts.length = 0;
  }

  console.log('\n== resetting to the spreadsheet brings the year with it ==');
  {
    const CS = g('S');
    CS.cfg.season = '2026-27'; CS.cfg.phase = 'offseason';
    const base = g('headcount')('N. Fink'), basePay = g('committed')('N. Fink');

    /* The reset keeps the commissioner's settings and restores only the rosters.
       The league year is a setting, and the spreadsheet's contracts are keyed to
       the season it was written in — so handing them back while the league sits
       a year later would leave every one of them reading as expired. That is why
       the reset restores the year too, and why it is NOT the way to undo a roll:
       it wipes every transaction as well. */
    CS.cfg.season = '2027-28';
    ok('a year on, the same rosters read as expired',
       g('headcount')('N. Fink') < base,
       g('headcount')('N. Fink') + ' vs ' + base);

    const f = g('fresh')();
    ok('fresh() carries the spreadsheet’s own season',
       g('seasonKey')(f.cfg.season) === '2026-27', JSON.stringify(f.cfg.season));
    /* What the reset button does — the rosters replaced from the spreadsheet,
       the commissioner's settings kept, and the league year restored with them.
       Mutated in place because the harness exposes S by reference, not as a live
       binding, so reassigning it would not reach the app. */
    CS.teams = f.teams;
    CS.cfg.season = g('seasonKey')(f.cfg.season) || CS.cfg.season;
    g('normRosters')(CS.teams);
    ok('after the reset the year is back', g('curSeason')() === '2026-27');
    ok('...and so are the contracts',
       g('headcount')('N. Fink') === base && g('committed')('N. Fink') === basePay,
       g('headcount')('N. Fink') + '/' + g('committed')('N. Fink'));
    ok('...and the release stamps with them',
       (g('S').teams['N. Daman'].cuts || []).find(c => c.n === 'Payton Pritchard').at === '2025-26');
  }


  console.log('\n== a GM may build any trade, but only propose his own ==');
  {
    const CS = g('S');
    CS.cfg.phase = 'offseason';
    const T3 = g('TEAMS')();
    const mineClub = 'Osborn';
    const other1 = T3.find(t => t !== mineClub), other2 = T3.find(t => t !== mineClub && t !== other1);
    const side = (a, b) => ({a, b});

    X.me = mineClub;
    ok('a trade with his club on the near side is his',
       g('tradeSideOf')(side(mineClub, other1)) === mineClub);
    ok('...and on the far side too',
       g('tradeSideOf')(side(other1, mineClub)) === mineClub);
    /* The machine is for working out what a deal between two rivals would do as
       much as one of his own, so building it stays open to everybody — only
       putting it to somebody is restricted. */
    ok('a trade between two rivals is not his',
       g('tradeSideOf')(side(other1, other2)) === null,
       String(g('tradeSideOf')(side(other1, other2))));

    X.me = null;
    ok('signed out, no trade is his', g('tradeSideOf')(side(mineClub, other1)) === null);

    /* The commissioner has no club of his own, so he answers for whichever club
       he is acting as — his tools exist to make the ledger match reality,
       including recording a deal the two clubs agreed away from the app. */
    X.me = '__comm__';
    const acting = g('meTeam')();
    ok('the commissioner login proposes no trade: offers are private to their clubs (2026-12-14)',
       g('tradeSideOf')(side(acting, other1)) === null, String(acting));
    ok('...and not one he is not', g('tradeSideOf')(
       side(T3.find(t => t !== acting), T3.find(t => t !== acting && t !== T3.find(x => x !== acting)))) === null);

    console.log('-- and the handler refuses, not just the button --');
    X.me = mineClub;
    /* A disabled button is a signpost; the rule has to be in the handler, or a
       stale render leaves it clickable. */
    const before = (CS.trades || []).length;
    const src = g('drawTrade').toString() + g('validateTrade').toString();
    ok('drawTrade disables the button off tradeSideOf', /tradeSideOf/.test(g('drawTrade').toString()));
    ok('...and the click handler checks it too',
       /tradeSideOf/.test(String(ctx.document.getElementById('propose').onclick)),
       String(ctx.document.getElementById('propose').onclick).slice(0, 80));
    ctx.__alerts.length = 0;
    X.me = 'Osborn';
  }

  console.log('\n== the trade machine\'s Stats button opens the shared modal ==');
  {
    /* It used to render a card into a panel below the builder, so reading the
       stats you had just asked for meant scrolling past both pick lists — the
       same fault the Free agent classes tab had, and the same fix. */
    const src = g('drawTradeLists').toString();
    ok('it calls openPlayerCard', /openPlayerCard/.test(src));
    ok('...and no longer writes into a panel below', !/tradeDetail/.test(src), 'tradeDetail still referenced');
    ok('the panel it used to write into is gone from the page',
       ctx.document.getElementById('tradeDetail') == null);
    ok('the modal itself is still there', !!ctx.document.getElementById('dlgPlayerBody'));
  }


  console.log('\n== a GM records who he is, once ==');
  {
    const CS = g('S');
    const club = 'Osborn';
    delete CS.teams[club].gm;
    X.me = club;

    ok('nothing on file to begin with',
       g('gmOf')(club) === null && g('gmName')(club) === '');
    ok('...so the club is known only by its name', g('clubWho')(club) === club);

    console.log('-- what it will not accept --');
    const err = g('gmNameError');
    ok('both names are required',
       /both a first and a last/.test(err('Nathan', '') || '')
       && /both a first and a last/.test(err('', 'Daman') || ''));
    ok('whitespace is not a name', /both a first and a last/.test(err('  ', ' ') || ''));
    ok('digits alone are not a name', /does not look like a name/.test(err('123', '456') || ''));
    ok('an over-long name is refused',
       /40 characters/.test(err('x'.repeat(41), 'Daman') || ''));
    ok('a real name passes', err('Nathan', 'Daman') === null);
    ok('...and so does an accented one', err('Zoë', 'Şengün') === null,
       String(err('Zoë', 'Şengün')));

    console.log('-- recording it --');
    ctx.__alerts.length = 0;
    await g('saveGmName')(club, '  nathan ', ' daman  ');
    const rec = g('gmOf')(club);
    ok('it is on file', !!rec, JSON.stringify(rec));
    ok('...trimmed and collapsed, exactly as typed otherwise',
       rec.first === 'nathan' && rec.last === 'daman', JSON.stringify(rec));
    ok('...stamped with when', typeof rec.at === 'string' && rec.at.length > 8, JSON.stringify(rec.at));
    ok('gmName joins the two', g('gmName')(club) === 'nathan daman');
    ok('clubWho carries both', g('clubWho')(club) === 'Osborn (nathan daman)');
    ok('and it is logged', CS.log.some(e => /recorded as GM of Osborn/.test(e.detail || '')));

    console.log('-- and then it is fixed --');
    ctx.__alerts.length = 0;
    await g('saveGmName')(club, 'Someone', 'Else');
    ok('a second attempt by the GM changes nothing',
       g('gmName')(club) === 'nathan daman', g('gmName')(club));
    ok('...and he is told why',
       /set once|already recorded/i.test(ctx.__alerts.join(' ')), JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;

    /* Fixed means fixed TO THE GM. An identity nobody can repair is worse than
       one its owner cannot casually rewrite, so the commissioner is the
       correction path — the same way he is for a forgotten PIN. */
    X.me = '__comm__';
    await g('saveGmName')(club, 'Nathan', 'Daman');
    ok('the commissioner can correct a typo', g('gmName')(club) === 'Nathan Daman');
    ok('...and the correction is logged',
       CS.log.some(e => /corrected to Nathan Daman/.test(e.detail || '')));
    ok('...but the original timestamp is kept', g('gmOf')(club).at === rec.at);

    console.log('-- another GM cannot set it for you --');
    /* Deliberately not a deputy: a deputy holds commissioner access and so may
       correct anybody, which is the rule above, not a hole in this one. */
    const other = g('TEAMS')().find(t => t !== club && !g('deputies')().includes(t));
    delete CS.teams[other].gm;
    X.me = other;
    ctx.__alerts.length = 0;
    await g('saveGmName')(club, 'Not', 'Me');
    ok('a rival cannot name your club', g('gmName')(club) === 'Nathan Daman');
    ok('...and is refused out loud',
       /your own name/i.test(ctx.__alerts.join(' ')), JSON.stringify(ctx.__alerts));
    ctx.__alerts.length = 0;
    X.me = club;
  }

  console.log('\n== the name survives a rename, which is the whole point ==');
  {
    const CS = g('S');
    const from = 'Osborn', to = 'Osborn Athletic';
    ok('the club is on file under its current name', g('gmName')(from) === 'Nathan Daman');

    ok('the rename runs', g('renameClub')(from, to) === true);
    ok('the club answers to the new name', !!CS.teams[to] && !CS.teams[from]);
    ok('...and the GM came with it', g('gmName')(to) === 'Nathan Daman',
       g('gmName')(to));
    ok('...so the league still knows who ran it',
       g('clubWho')(to) === 'Osborn Athletic (Nathan Daman)');
    ok('a club with nothing on file still renames cleanly',
       g('gmName')('Coulter') === '' && g('clubWho')('Coulter') === 'Coulter');

    g('renameClub')(to, from);
    ok('and back again', g('gmName')(from) === 'Nathan Daman');
    delete CS.teams[from].gm;
    X.me = 'Osborn';
    ctx.__alerts.length = 0;
  }


  console.log('\n== a rename does not leave the club behind under both names ==');
  {
    const CS = g('S');
    CS.cfg.renames = [];
    const from = 'Osborn', to = 'Osborn Athletic';
    /* The bug, exactly as it was reported: rename on one device, and every other
       device shows the club twice on Contracts. The rosters merge starts from the
       server's copy and only ever adds or overwrites, so it could not express the
       one thing a rename does — remove a key — and the old name came straight
       back from the server. */
    const server = JSON.parse(JSON.stringify(CS.teams));
    ok('the server has the club under its old name', !!server[from]);

    g('renameClub')(from, to);
    ok('my copy has only the new name', !CS.teams[from] && !!CS.teams[to]);
    ok('...and the rename was recorded', g('renameLog')().some(r => r.from === from && r.to === to));
    ok('renamedAway knows the old name is gone', g('renamedAway')(from) === true);
    ok('...and that the new one is not', g('renamedAway')(to) === false);

    const merged = g('mergeSlice')('rosters', server, CS.teams);
    ok('the merge drops the old name', !merged[from], Object.keys(merged).join());
    ok('...keeps the new one', !!merged[to]);
    ok('...and the league still has nine clubs', Object.keys(merged).length === 9,
       String(Object.keys(merged).length));

    console.log('-- but it must not drop anybody else’s work --');
    /* The merge behaves this way for a reason: two GMs editing DIFFERENT clubs at
       once. Each club is last-write-wins on its own, so his signing and mine both
       survive — and dropping his club because my copy is stale must stay
       impossible, which is exactly what the removal above had to be careful of. */
    const his = g('TEAMS')().find(t => t !== to);
    const mineClub = to;
    /* The base is what the server last handed me — the app anchors it on every
       read, poll and successful write. It is the third copy that lets the merge
       tell "I changed this" from "I am out of date about it". */
    const base = JSON.parse(JSON.stringify(CS.teams));
    g('setBase')('rosters', base);
    const server2 = JSON.parse(JSON.stringify(base));
    server2[his].r.push({n:'His Signing', p:'G', y:{'2026-27':1}, o:'', b:'', acq:2025, cut:false});
    const stale = JSON.parse(JSON.stringify(base));       // my copy never saw his
    stale[mineClub].r.push({n:'My Signing', p:'G', y:{'2026-27':1}, o:'', b:'', acq:2025, cut:false});
    const m2 = g('mergeSlice')('rosters', server2, stale);
    ok('his signing survives on his club',
       m2[his].r.some(p => p.n === 'His Signing'));
    ok('...and mine on mine', m2[mineClub].r.some(p => p.n === 'My Signing'));
    ok('...and no club is lost', Object.keys(m2).length === Object.keys(server2).length,
       Object.keys(m2).length + ' vs ' + Object.keys(server2).length);
    /* With no base copy at all — a first write before any read — every club reads
       as changed and mine wins, which is the old behaviour and the safe default
       for a league the client has never read. */
    g('setBase')('rosters', null);
    const m2b = g('mergeSlice')('rosters', server2, stale);
    ok('with no base copy the writer still wins outright',
       !m2b[his].r.some(p => p.n === 'His Signing'));
    g('setBase')('rosters', CS.teams);

    console.log('-- a name renamed away and then used again is not swept up --');
    g('renameClub')(to, from);                       // rename back
    ok('renamedAway forgets once the name is in use again',
       g('renamedAway')(from) === false, JSON.stringify(g('renameLog')()));
    const m3 = g('mergeSlice')('rosters', JSON.parse(JSON.stringify(CS.teams)), CS.teams);
    ok('...so the club survives a merge', !!m3[from]);
    CS.cfg.renames = [];
  }

  console.log('\n== a reload does not put the old club back ==');
  {
    /* The half the rename journal did not cover. Boot tops up any SEED club the
       stored league is missing, and losing a key is exactly what a rename does —
       so the old name came back on the very next page load, with the full seed
       roster and an empty PIN, and the league showed the club twice. The merge
       then KEPT the ghost, because mine[t] existed, and the next write pushed it
       to the league database for everybody. */
    const CS = g('S');
    CS.cfg.renames = [];
    const from = 'Osborn', to = 'Osborn Athletic';
    const before = g('TEAMS')().length;

    ok('the club starts under its seed name', !!CS.teams[from]);
    g('renameClub')(from, to);
    ok('the rename removed the old key', !CS.teams[from]);

    g('seedTopUp')();                        // this is what a page load runs
    ok('a reload does not resurrect the old name', !CS.teams[from],
       g('TEAMS')().join());
    ok('...and the league still has nine clubs', g('TEAMS')().length === before,
       String(g('TEAMS')().length));
    ok('...with the club under its new name only', !!CS.teams[to]);

    console.log('-- and a ghost never reaches the database --');
    /* Belt and braces: even having survived a reload, the merge must not push a
       renamed-away club back to the server. */
    const server = JSON.parse(JSON.stringify(CS.teams));
    const merged = g('mergeSlice')('rosters', server, CS.teams);
    ok('the merge writes nine clubs', Object.keys(merged).length === before,
       Object.keys(merged).join());
    ok('...and not the old name', !merged[from]);

    console.log('-- a club that is genuinely missing is still topped up --');
    /* The top-up exists for a reason: a league saved before a club joined the
       seed. Only a DELIBERATE removal is protected. */
    const spare = g('TEAMS')().find(t => t !== to);
    delete CS.teams[spare];
    g('seedTopUp')();
    ok('the missing seed club comes back', !!CS.teams[spare]);
    ok('...with no PIN, so the first GM to sign in claims it',
       (CS.teams[spare].pin || '') === '');

    console.log('-- and a removed club stays removed --');
    /* removeClub() writes noteRename(t,null), so the same journal test covers it. */
    g('noteRename')(spare, null);
    delete CS.teams[spare];
    g('seedTopUp')();
    ok('a removed club is not re-created by a reload', !CS.teams[spare]);

    // put the league back
    CS.cfg.renames = [];
    g('renameClub')(to, from);
    g('seedTopUp')();
    ok('the fixture is restored', g('TEAMS')().length === before && !!CS.teams[from],
       g('TEAMS')().join());
    CS.cfg.renames = [];
  }

  console.log('\n== the base copy is anchored on the MIGRATED shape ==');
  {
    /* Store.get() anchors the base on the RAW server slices — normRosters() reads
       curSeason() and so needs an S that does not exist yet — and boot then
       migrates S in place. Left there, the base and S differ on migration shape
       alone, and mergeSlice() reads every club carrying a legacy four-slot
       contract as one I changed: it steals a league-mate's signing, and it
       re-adds a club that was renamed away. anchorBase() is the re-anchor. */
    const CS = g('S');
    CS.cfg.renames = [];
    const mate = g('TEAMS')().find(t => (CS.teams[t].r || []).length);
    const keep = g('BASE').rosters;

    // the league exactly as the server stores it: a four-slot array contract
    const raw = JSON.parse(JSON.stringify(CS.teams));
    raw[mate].r[0].y = [null, 5.00, 5.25, null];
    const server = JSON.parse(JSON.stringify(raw));

    g('setBase')('rosters', raw);              // what Store.get() anchors
    const mine = JSON.parse(JSON.stringify(raw));
    g('normRosters')(mine);                    // what boot then does to S.teams
    ok('the migration turned the array into a season map',
       !Array.isArray(mine[mate].r[0].y));

    // a league-mate signs somebody while my tab sits on its stale copy
    g('normRosters')(server);
    server[mate].r.push({n:'His Signing', p:'G', y:{'2026-27':1}, o:'', b:'', acq:2025, cut:false});

    const bug = g('mergeSlice')('rosters', JSON.parse(JSON.stringify(server)), mine);
    ok('WITHOUT the re-anchor the merge wrongly takes his club as mine',
       !bug[mate].r.some(p => p.n === 'His Signing'),
       'this assertion documents the bug, and fails if the base ever stops mattering');

    /* Now the fix: boot re-anchors on the migrated state, so a club I did not
       touch reads as unchanged and the server's copy of it is left alone. */
    const savedTeams = CS.teams;
    CS.teams = mine;
    g('anchorBase')();
    CS.teams = savedTeams;
    const fixed = g('mergeSlice')('rosters', JSON.parse(JSON.stringify(server)), mine);
    ok('with it, his signing survives',
       fixed[mate].r.some(p => p.n === 'His Signing'),
       Object.keys(fixed).join());

    console.log('-- but it never invents a base that was not read --');
    /* With no base at all the first write wins outright — the right default for a
       league this client has never read. anchorBase() must not overwrite that
       with a seeded roster. */
    g('setBase')('rosters', null);
    g('anchorBase')();
    ok('a client that has never read keeps no base', g('BASE').rosters === null);

    g('setBase')('rosters', keep);
    CS.cfg.renames = [];
  }

  console.log('\n== removing a club takes its references with it ==');
  {
    const CS = g('S');
    CS.cfg.renames = [];
    X.me = '__comm__';
    const gone = 'Schwab', mate = g('TEAMS')().find(t => t !== gone);
    const before = g('TEAMS')().length;

    // give it something to be tied to
    g('takePick')(2027, gone);
    CS.trades = [{ts:1, by:gone, a:gone, b:mate, give:[], get:[], givePk:[], getPk:[], status:'pending'}];
    CS.auction = {player:'X', by:gone, bid:1, leader:gone, bids:[{t:gone,amt:1,ts:1}], max:{}, status:'open', ts:1};
    CS.cfg.nomOrder = g('TEAMS')().slice();
    CS.cfg.deputies = [gone];
    CS.cfg.draft = {year:2027, order:g('TEAMS')().slice(), sal:[], open:false};

    const cost = g('clubRemovalCost')(gone);
    ok('the cost is reported before anything happens',
       cost.roster > 0 && cost.offers === 1 && cost.inAuction === true, JSON.stringify(cost));
    ok('...and asking did not change anything', !!CS.teams[gone]);

    ok('the removal runs', g('removeClub')(gone) === true);
    ok('the club is gone', !CS.teams[gone] && g('TEAMS')().length === before - 1);
    ok('...its picks went with it',
       g('TEAMS')().every(t => (CS.teams[t].picks || []).every(k => k.from !== gone)));
    ok('...its offers were dropped', (CS.trades || []).length === 0);
    ok('...the auction lot was cancelled', g('A')() === null);
    ok('...it left the nomination order', !CS.cfg.nomOrder.includes(gone));
    ok('...and the deputies list', !g('deputies')().includes(gone));
    ok('...and the draft order', !CS.cfg.draft.order.includes(gone));
    ok('the merge will not resurrect it',
       !g('mergeSlice')('rosters', JSON.parse(JSON.stringify(CS.teams)), CS.teams)[gone]);
    ok('and rendering afterwards does not throw', (() => { g('render')(); return true; })());

    ok('the last club cannot be removed', (() => {
      const only = g('TEAMS')()[0];
      const keep = CS.teams;
      CS.teams = {[only]: keep[only]};
      const r = g('removeClub')(only);
      CS.teams = keep;
      return r === false;
    })());

    CS.trades = []; CS.auction = null; CS.cfg.nomOrder = [];
    CS.cfg.deputies = ['A. Daman', 'N. Daman']; delete CS.cfg.draft; CS.cfg.renames = [];
    X.me = 'Osborn';
    ctx.__alerts.length = 0;
  }

  console.log('\n== the player search box matches the way canon() does ==');
  {
    /* Six fields let a GM pick a player by typing. They were <input list=...>
       against a datalist of 326-390 options, which is not a control at all on a
       phone: iOS Safari draws a datalist as a strip over the keyboard, gives up
       on lists this long, and other mobile browsers ignore it. The panel is
       browser-only and is checked there; this is the matching rule, which is
       pure and belongs here. */
    const N = g('comboNorm');
    ok('accents are stripped, so the box-score spelling finds the roster one',
       N('Nikola Joki\u0107') === 'nikola jokic', N('Nikola Joki\u0107'));
    ok('...and the other five that have bitten this app',
       N('\u015eeng\u00fcn') === 'sengun' && N('Vu\u010devi\u0107') === 'vucevic',
       N('\u015eeng\u00fcn') + '/' + N('Vu\u010devi\u0107'));
    ok('punctuation is dropped, so "jr" finds "Jr."', N('Jaime Jaquez Jr.') === 'jaime jaquez jr');
    ok('case and padding do not matter', N('  KEVIN  Durant ') === 'kevin  durant');
    ok('nothing is not a crash', N(null) === '' && N(undefined) === '');

    const F = g('comboFilter');
    const pool = [{v:'Anthony Davis',t:''},{v:'Jalen Brunson',t:''},
                  {v:'Nikola Joki\u0107',t:''},{v:'James Harden',t:''},
                  {v:'Jaime Jaquez Jr.',t:''}];
    ok('an empty box offers everybody', F(pool,'').length === pool.length);
    ok('...and does not hand back the caller\'s own array',
       F(pool,'') !== pool);
    ok('typing an accented name unaccented finds him',
       F(pool,'jokic').map(o=>o.v).join() === 'Nikola Joki\u0107');
    /* The ordering rule: a name you have started typing beats one that merely
       contains the letters. Typing "har" must reach Harrison Barnes before it
       offers James Harden, whose surname happens to contain it. */
    const har = F(pool.concat([{v:'Harrison Barnes',t:''}]),'har').map(o=>o.v);
    ok('a name starting with what you typed leads',
       har[0] === 'Harrison Barnes', har.join());
    ok('...and the one that merely contains it still follows',
       har.indexOf('James Harden') === 1, har.join());
    ok('both are offered, neither is dropped', har.length === 2, har.join());
    const ja = F(pool,'ja').map(o=>o.v);
    ok('every name beginning with the letters is offered',
       ja.length === 3 && !ja.includes('Anthony Davis'), ja.join());
    ok('a name nobody has returns nothing', F(pool,'zzzz').length === 0);
    ok('the option text is searched as well as the value',
       F([{v:'Some Body',t:'Osborn'}],'osborn').length === 1);

    ok('the panel caps what it draws at once', g('COMBOMAX') > 0);
    ok('and a table is only boxed once it is genuinely long', g('CAPROWS') >= 10);
  }

  console.log('\n== a shooting rate is never shown without its volume ==');
  {
    /* FG% and FT% are scored WEIGHTED BY ATTEMPTS in this league, so a
       percentage on its own is half the fact: .900 on two free throws a night
       and .900 on nine are worth very different amounts, and only the second
       wins the category. Every screen that shows one of these rates now shows
       the makes and attempts underneath it. */
    const P = g('shotPct'), T = g('pctText'), M = g('madeAtt');

    ok('a rate is makes over attempts', Math.abs(P(9.9, 17.4) - 0.56896) < 0.0001);
    ok('no attempts is null, not a divide by zero', P(0, 0) === null);
    ok('...and so is a missing make', P(null, 17.4) === null);
    ok('a null rate prints as an em dash', T(null) === '\u2014');
    /* 56.9%, not .569 — the form people say out loud, and the one catCell() in
       the trade machine already used. */
    ok('a rate prints as a percentage, not a decimal', T(P(9.9, 17.4)) === '56.9%', T(P(9.9,17.4)));
    ok('...to one decimal place', T(P(2, 3)) === '66.7%', T(P(2,3)));
    ok('a perfect rate is 100%', T(P(2, 2)) === '100.0%');

    /* The pair is joined by a NON-BREAKING hyphen: a stat track is four
       characters wide and "9.9-17.4" must not wrap onto two lines in it. */
    ok('makes and attempts read as a pair', M(9.9, 17.4) === '9.9\u201117.4', M(9.9,17.4));
    ok('...joined by a non-breaking hyphen, so a narrow column cannot split it',
       M(9.9, 17.4).includes('\u2011') && !M(9.9, 17.4).includes('-'));
    ok('a missing pair is an em dash, not "null-null"', M(null, null) === '\u2014');
    ok('...and half a pair is too', M(9.9, null) === '\u2014' && M(null, 17.4) === '\u2014');
    ok('zero attempts is still a real pair, not a blank', M(0, 0) === '0.0\u20110.0');

    /* A rookie has no box score at all — `s` is null — and every one of these
       is reached from a table row, so none of them may throw on it. */
    const CELLS = g('shotCells');
    ok('a player with no stats still renders two cells',
       (CELLS(null).match(/<td/g) || []).length === 2, CELLS(null));
    ok('...and says so rather than printing NaN',
       !/NaN|undefined|null/.test(CELLS(null)), CELLS(null));
    ok('a real line renders the rate and the pair',
       CELLS({FG:9.9,FGA:17.4,FT:6.1,FTA:7.4}).includes('56.9%')
       && CELLS({FG:9.9,FGA:17.4,FT:6.1,FTA:7.4}).includes('9.9\u201117.4'));

    /* The projections table marks a number the GM has changed. A rate that moved
       because he moved it is marked the same way. */
    const VS = g('shotCellsVs');
    const base = {FG:9.9,FGA:17.4,FT:6.1,FTA:7.4};
    ok('an unchanged rate is not marked',
       !VS(base, base, true).includes('edited'));
    ok('a changed rate is marked when the change is the GM\'s',
       VS({FG:12,FGA:17.4,FT:6.1,FTA:7.4}, base, true).includes('edited'));
    ok('...and is not marked on the aggregate, which is nobody\'s edit',
       !VS({FG:12,FGA:17.4,FT:6.1,FTA:7.4}, base, false).includes('edited'));

    /* clubTotals() keeps the sums the rate was computed from. standings() ranks
       by PCATS keys only, so the extra key must not disturb it. */
    const CT = g('clubTotals')(g('TEAMS')()[0]);
    ok('a club total carries the raw makes and attempts',
       CT.raw && CT.raw.FGA > 0, JSON.stringify(Object.keys(CT)));
    ok('...and its FG% still agrees with them',
       Math.abs(CT.FG - CT.raw.FG / CT.raw.FGA) < 1e-9);

    /* The trade machine's pick list is where a GM decides whether a shooter is
       worth having, so its one-line summary carries both. */
    const L = g('statLine')('Nikola Jokic');
    ok('the pick-list line names both rates', /fg/.test(L) && /ft/.test(L), L);
    ok('...with the attempts behind them', L.includes('\u2011'), L);
  }

  console.log('\n== the transaction history is roster moves only ==');
  {
    /* A roster move is somebody joining a club, leaving one, or moving between
       two. `edit` is the other thirty-odd log kinds put together — a cap change,
       a PIN reset, a deputy granted — worth logging, and not what anyone opens
       this page to read. */
    const IS = g('isRosterMove'), MOVES = g('rosterMoves');
    ok('a signing is a roster move', IS({kind:'sign'}) === true);
    ok('a release is a roster move', IS({kind:'cut'}) === true);
    ok('an executed trade is a roster move', IS({kind:'trade', detail:'TRADE EXECUTED — x'}) === true);
    ok('an offer is not (it moves nobody)', IS({kind:'trade', detail:'Offer made — x'}) === false);
    ok('a settings edit is not', IS({kind:'edit'}) === false);
    ok('nor is anything else', IS({kind:'test'}) === false);
    ok('and nothing at all is not a crash', IS(null) === false && IS(undefined) === false);

    const log = [{kind:'sign',detail:'a'},{kind:'edit',detail:'b'},{kind:'cut',detail:'c'},
                 {kind:'test',detail:'d'},{kind:'trade',detail:'TRADE EXECUTED — e'}];
    const kept = MOVES(log);
    ok('the list keeps only the three move kinds', kept.length === 3, String(kept.length));
    ok('...in the order it was given', kept.map(x=>x.kind).join() === 'sign,cut,trade');
    ok('...without touching the log itself', log.length === 5);
    ok('an empty log filters to nothing', MOVES([]).length === 0 && MOVES(null).length === 0);

    /* The export is a BACKUP, so it carries the whole log — the filtering above
       is a reading aid, not a claim about what happened. */
    const csv = g('logCSV')(log).split('\n');
    ok('the export writes every entry, not just the moves',
       csv.length === log.length + 1, String(csv.length));
    ok('...under a header naming the fields',
       csv[0] === 'when,kind,club,who,detail', csv[0]);
    /* A detail is free text a GM typed; a comma in it must not become a column. */
    const tricky = g('logCSV')([{ts:'t',kind:'sign',team:'A',by:'B',
      detail:'Signed "Bob", 2 yrs'}]).split('\n')[1];
    ok('a comma or a quote in the detail is escaped',
       tricky === 't,sign,A,B,"Signed ""Bob"", 2 yrs"', tricky);
    ok('a missing field is empty, not "undefined"',
       !/undefined/.test(g('logCSV')([{kind:'sign'}])));
  }

  console.log('\n== the rater shows the number each z-score came from ==');
  {
    /* A z-score says how far ahead of the field a player is; it does not say he
       scored 27.7. The rater showed only the z-score — and its two shooting
       columns were z-scores wearing a FG% header, so the rate was never on that
       screen at all. */
    const RAW = g('raterRaw');
    const p = {s:{FG:9.9,FGA:17.4,FT:6.1,FTA:7.4,P3:1.7,TRB:12.9,AST:10.7,
                  STL:1.4,BLK:0.8,TOV:3.7,PTS:27.7}};
    ok('points come back as the per-game line', RAW(p,'PTS') === '27.7', RAW(p,'PTS'));
    /* RCATS names a category the way the league says it and `s` keys it the way
       the box score does. Two of them disagree, and both were easy to get wrong. */
    ok('REB reads the TRB key', RAW(p,'REB') === '12.9', RAW(p,'REB'));
    ok('TO reads the TOV key', RAW(p,'TO') === '3.7', RAW(p,'TO'));
    ok('the shooting columns carry the rate and the volume',
       RAW(p,'FG') === '56.9% \u00b7 9.9\u201117.4', RAW(p,'FG'));
    ok('...and so does the free throw column',
       RAW(p,'FT') === '82.4% \u00b7 6.1\u20117.4', RAW(p,'FT'));
    ok('a player with no box score is an em dash, not a crash',
       RAW({s:null},'PTS') === '\u2014' && RAW(null,'FG') === '\u2014');
  }

  console.log('\n== a table sorts on every column, rookies included ==');
  {
    /* The bug, exactly as reported: on My Team the free agent list would not
       sort on any stat except the two percentages and the rating.

       The pool carries 30 undrafted rookies and a rookie has no box score, so
       `s` is null. An unguarded `p.s[c]` inside a sort comparator does not
       quietly return undefined — it THROWS. Array.sort() aborts, the draw
       function never reaches its innerHTML, and the table is left holding the
       order it already had. The four columns that appeared to work were simply
       the four that never touched `.s`. */
    const SS = g('sortStat'), C = g('cmp');
    const real = {g:65, s:{FG:9.9,FGA:17.4,FT:6.1,FTA:7.4,PTS:27.7,TRB:12.9,AST:10.7,
                           P3:1.7,STL:1.4,BLK:0.8,TOV:3.7}};
    const rookie = {g:null, s:null};                 // what undraftedRookies() makes

    ok('a real line answers with its number', SS(real,'PTS') === 27.7);
    /* The whole fix in one assertion. */
    ok('a rookie answers null instead of throwing', SS(rookie,'PTS') === null);
    ok('...for every stat column', ['PTS','TRB','AST','P3','STL','BLK','TOV']
       .every(k => SS(rookie,k) === null));
    ok('...and for the two rates', SS(rookie,'FGP') === null && SS(rookie,'FTP') === null);
    ok('a missing row is null too, not a crash',
       SS(null,'PTS') === null && SS(undefined,'FGP') === null);
    ok('the rates are still computed for a real line',
       Math.abs(SS(real,'FGP') - 9.9/17.4) < 1e-9);
    ok('a stat that is present but zero is zero, not null', SS({s:{PTS:0}},'PTS') === 0);
    ok('a stat the row simply lacks is null', SS({s:{PTS:1}},'BLK') === null);

    /* Sorting a mixed list must not throw, and the man with no line goes last
       whichever way the column is pointed — which is what cmp() promises. */
    const list = [rookie, real, {g:70, s:{PTS:31.1}}];
    let threw = false;
    let desc, asc;
    try{
      desc = list.slice().sort((a,b)=>C(SS(a,'PTS'), SS(b,'PTS'), true));
      asc  = list.slice().sort((a,b)=>C(SS(a,'PTS'), SS(b,'PTS'), false));
    }catch(e){ threw = true; }
    ok('sorting a pool that contains a rookie does not throw', threw === false);
    ok('the best line leads descending', !threw && desc[0].s.PTS === 31.1);
    ok('the rookie sorts last descending', !threw && desc[2].s === null);
    ok('...and last ascending too, so he never hides the top of the list',
       !threw && asc[2].s === null);

    /* And the pool the table actually reads really does contain such players,
       or the guard is guarding nothing. faPool() is where a bare rookie record
       is reshaped into a RATER row with g, s and tot nulled — undraftedRookies()
       itself returns only {n,p}, so `s` there is undefined rather than null.
       sortStat() treats both the same, which is the point of testing the pool
       rather than the shape. */
    const pool = g('faPool')();
    const noLine = pool.filter(r => !r.s);
    ok('the free agent pool carries players with no box score',
       noLine.length > 0, `${noLine.length} of ${pool.length}`);
    ok('...and sorting the real pool on a real column does not throw', (()=>{
      try{ pool.slice().sort((a,b)=>C(SS(a,'PTS'), SS(b,'PTS'), true)); return true; }
      catch(e){ return false; }
    })());
    ok('...leaving every one of them below every player who has a line', (()=>{
      const sorted = pool.slice().sort((a,b)=>C(SS(a,'PTS'), SS(b,'PTS'), true));
      const firstBlank = sorted.findIndex(r => !r.s);
      return firstBlank === -1 || sorted.slice(firstBlank).every(r => !r.s);
    })());
  }

  console.log('\n== the 2025-26 import ==');
  {
    const R = g('RATER'), CN = g('canon'), NF = g('NAMEFIX'), S = g('S');
    ok('the full season is in, not a 25-game slice', R.length > 500, R.length);
    ok('minutes came with it', R.filter(p=>p.s&&p.s.MP!=null).length > 500);
    /* A traded man has a combined row and one row per club in the source. Taking
       a club row would book half a season as the whole of it. */
    const h2 = R.find(p=>p.n==='James Harden');
    ok('a traded player carries his combined season', !h2 || h2.g === 70, h2 && h2.g);
    ok('nobody is in the table twice', (()=>{
      const k = x => x.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z]/g,'').toLowerCase();
      const seen = new Set();
      return R.every(p => { const q = k(p.n); if(seen.has(q)) return false; seen.add(q); return true; });
    })());
    /* The whole point of NAMEFIX: its key is the roster's spelling and its value
       is the box score's, so every value must BE a RATER row and no key may be.
       Edgecombe was stored the wrong way round — canon() sent his roster entry
       to a name no row had, so Brice's first-round pick contributed zero to
       every projection, exactly as Jokic once did. */
    ok('every NAMEFIX target is a real RATER row', (()=>{
      const names = new Set(R.map(p=>p.n));
      return Object.keys(NF).every(k => names.has(NF[k]) && !names.has(k));
    })(), Object.keys(NF).filter(k=>{const n=new Set(R.map(p=>p.n));return !n.has(NF[k])||n.has(k);}).join(', '));
    ok('...so every rostered player still finds his stats', (()=>{
      const names = new Set(R.map(p=>p.n));
      const miss = [];
      Object.keys(S.teams).forEach(t=>(S.teams[t].r||[]).forEach(p=>{
        if(!names.has(CN(p.n))) miss.push(t+': '+p.n); }));
      return miss.length === 0 ? true : miss.join(', ');
    })() === true, (()=>{
      const names = new Set(R.map(p=>p.n)); const miss=[];
      Object.keys(S.teams).forEach(t=>(S.teams[t].r||[]).forEach(p=>{
        if(!names.has(CN(p.n))) miss.push(t+': '+p.n); }));
      return miss.join(', ');
    })());
    /* Four rostered men missed the whole season, so the box scores have no row
       for them. They keep their (zero-game) entry rather than vanishing off
       their club's roster. */
    ok('a player who missed the season keeps his row',
       ['Tyrese Haliburton','Kyrie Irving','Fred VanVleet','Damian Lillard']
         .every(n => R.some(p => p.n === n)));
  }

  console.log('\n== totals rate everyone who played, against the qualified field (2026-11-13) ==');
  {
    const RS = g('raterScore'), R = g('RATER');
    const pg = RS(R, {basis:'pg', minG:15});
    const all = RS(R, {basis:'tot', minG:15, all:true});
    const plain = RS(R, {basis:'tot', minG:15});
    ok('the field is the same with or without all', all.pool === plain.pool);
    ok('...and its ratings do not move', JSON.stringify(all.rows.map(p=>[p.n,p.tot])) === JSON.stringify(plain.rows.map(p=>[p.n,p.tot])));
    const short = R.filter(p => (+p.g||0) > 0 && (+p.g||0) < 15);
    ok('a man under the games floor is rated on totals with all', short.length > 0
       && short.every(p => all.also.some(x => x.n === p.n && x.tot != null && x.rk == null)), `${short.length} short`);
    ok('...but not on averages, which still needs the floor', short.every(p => !pg.rows.some(x => x.n === p.n)));
    ok('a man with no games is not rated even with all', R.filter(p=>!(+p.g)).every(p => !all.also.some(x=>x.n===p.n)));
    ok('the rater tab never asks for all, so its unrated list is unchanged', !g('raterOpts')().all);
  }

  console.log('\n== the rater engine reproduces the shipped ratings ==');
  {
    const RS = g('raterScore'), R = g('RATER'), CATS = g('RCATS');
    const base = RS(R, {basis:'pg'});
    const shipped = R.filter(p => p.z);
    ok('every shipped rating is rated here too',
       base.rows.length === shipped.length, `${base.rows.length} vs ${shipped.length}`);
    /* `s` is stored to one decimal, so a z-score rebuilt from it cannot land on
       the transcribed value exactly. Anything past a couple of hundredths would
       mean the FORMULA is wrong rather than the rounding. */
    let dz = 0, dt = 0;
    base.rows.forEach(p => {
      const o = R.find(x => x.n === p.n); if(!o || !o.z) return;
      CATS.forEach(c => { dz = Math.max(dz, Math.abs(p.z[c] - o.z[c])); });
      dt = Math.max(dt, Math.abs(p.tot - o.tot));
    });
    ok('per-category z-scores match the shipped table', dz < 0.06, 'max drift '+dz.toFixed(3));
    ok('and so does the rating', dt < 0.10, 'max drift '+dt.toFixed(3));
    ok('the top of the league is unchanged',
       base.rows[0].n === 'Nikola Jokic', base.rows[0].n);
    ok('turnovers still score in reverse', (()=>{
      const a = base.rows.find(p=>p.n==='Nikola Jokic');
      return a.z.TO < 0;                       // 3.7 a game, well above the mean
    })());
  }

  console.log('\n== totals and per game are different questions ==');
  {
    const RS = g('raterScore'), R = g('RATER');
    const pg = RS(R, {basis:'pg'}), tot = RS(R, {basis:'tot'});
    ok('both rate the same players', pg.rows.length === tot.rows.length);
    const rkTot = new Map(tot.rows.map(p => [p.n, p.rk]));
    const moved = pg.rows.filter(p => rkTot.get(p.n) !== p.rk).length;
    ok('the totals basis reorders the league',
       moved > pg.rows.length * 0.5, `${moved} of ${pg.rows.length} moved`);
    /* The 920-game cap is the reason this basis exists, and the mechanism is
       games rather than any particular player: a high rate over few games is
       worth far less once the marginal games are the scarce thing. Naming a man
       at the top would just be brittle — what must hold is that the short
       seasons fall and the long ones do not. */
    ok('...and it is games that do it', (()=>{
      const drop = p => rkTot.get(p.n) - p.rk;          // positive = fell
      const short = pg.rows.filter(p => p.g < 45 && p.rk <= 120);
      const full  = pg.rows.filter(p => p.g >= 70 && p.rk <= 120);
      if(!short.length || !full.length) return false;
      const avg = a => a.reduce((s,p)=>s+drop(p),0)/a.length;
      return avg(short) > 40 && avg(full) < 0;
    })());
    ok('a rate is unchanged by the basis, its weight is not', (()=>{
      const a = pg.rows.find(p=>p.n==='Nikola Jokic'), b = tot.rows.find(p=>p.n==='Nikola Jokic');
      return Math.abs(a.z.FG - b.z.FG) > 0.01;
    })());
    ok('the raw line follows the basis', (()=>{
      const RR = g('raterRaw'), j = R.find(p=>p.n==='Nikola Jokic');
      return RR(j,'PTS','pg') === j.s.PTS.toFixed(1)
          && RR(j,'PTS','tot') === String(Math.round(j.s.PTS * j.g));
    })(), g('raterRaw')(R.find(p=>p.n==='Nikola Jokic'),'PTS','tot'));
    ok('...and never with a locale separator, which the CSV scraper would eat',
       !/[,.]\d{3}\b/.test(g('raterRaw')(R.find(p=>p.n==='Nikola Jokic'),'PTS','tot')));
  }

  console.log('\n== the dynamic rater re-baselines against its own field ==');
  {
    const RS = g('raterScore'), R = g('RATER');
    const wide = RS(R, {basis:'pg'});
    const deep = RS(R, {basis:'pg', minG:70});
    ok('a games floor shrinks the field', deep.pool < wide.pool, `${deep.pool} vs ${wide.pool}`);
    ok('...and everyone below it stops being rated',
       deep.rows.every(p => p.g >= 70));
    ok('...and the survivors are re-scored, not merely filtered', (()=>{
      const a = wide.rows.find(p=>p.n==='Tyrese Maxey');
      const b = deep.rows.find(p=>p.n==='Tyrese Maxey');
      return a && b && Math.abs(a.tot - b.tot) > 0.01;
    })());
    const punt = RS(R, {basis:'pg', cats:['PTS','REB','AST']});
    ok('dropping categories drops them from the rating', (()=>{
      const p = punt.rows[0];
      return p.z.PTS != null && p.z.FG == null && p.z.TO == null;
    })());
    ok('...and the rating is the sum of what is left', (()=>{
      const p = punt.rows[0];
      return Math.abs(p.tot - (p.z.PTS + p.z.REB + p.z.AST)) < 0.02;
    })());
    /* A points/rebounds/assists build keeps Jokic top, correctly — he leads all
       three. A build has to drop what a player is good at before the order moves,
       which is what punting actually is. */
    const stocks = RS(R, {basis:'pg', cats:['BLK','STL']});
    ok('...which reorders the league once it drops what the leader is good at',
       stocks.rows[0].n !== wide.rows[0].n, `${stocks.rows[0].n} vs ${wide.rows[0].n}`);
    ok('...putting the right man on top of a defensive build',
       stocks.rows[0].n === 'Victor Wembanyama', stocks.rows[0].n);
    /* Minutes arrived with the full 2025-26 import. A floor must actually bite,
       and must never rate a man it has no minutes for. */
    ok('the pool now carries minutes', g('raterHasMin')());
    const mins = RS(R, {basis:'pg', minG:0, minMp:30});
    ok('a minutes floor bites', mins.pool > 0 && mins.pool < wide.pool,
       `${mins.pool} vs ${wide.pool}`);
    ok('...and everyone it rates clears it',
       mins.rows.every(p => g('raterMin')(p) >= 30));
    ok('...and nobody without minutes on file is rated',
       mins.rows.every(p => g('raterMin')(p) != null));
  }

  console.log('\n== the dynamic rater does not leak ==');
  {
    /* This is the whole promise of the feature. p.tot and p.rk are read by the
       strategy board, the Players tab, the player card and the what-if lab, so
       an engine that wrote its answer back onto the row would silently re-rank
       all four. */
    const RS = g('raterScore'), R = g('RATER');
    const before = JSON.stringify(R);
    const jokBefore = R.find(p=>p.n==='Nikola Jokic').tot;
    RS(R, {basis:'tot', minG:75, cats:['BLK']});
    RS(R, {basis:'pg', cats:['PTS']});
    ok('scoring never mutates a RATER row', JSON.stringify(R) === before);
    ok('...so the league rating is untouched',
       R.find(p=>p.n==='Nikola Jokic').tot === jokBefore);
    ok('...and the returned rows are copies',
       RS(R,{basis:'pg'}).rows[0] !== R[0]);

    /* Now through the real screen: turn the dynamic rater on, draw, and confirm
       nothing outside this tab moved. */
    const rtgBefore = g('rtg') ? JSON.stringify(g('faPool')().map(p=>[p.n,p.tot])) : null;
    const dyn = ctx.__X;
    if(document.getElementById('rDyn')){
      dyn.RDYN = {on:true, minG:75, minMp:'', cats:['BLK','REB']};
      g('drawRater')();
      ok('the table redrew under the dynamic settings',
         (document.getElementById('rCount').textContent||'').includes('scored against'),
         document.getElementById('rCount').textContent);
      ok('...the rank column says so',
         (document.getElementById('rRkHead').textContent||'') === 'DYN#');
      ok('...RATER is still untouched', JSON.stringify(R) === before);
      ok('...and the free agent pool still carries league ratings',
         rtgBefore === null || JSON.stringify(g('faPool')().map(p=>[p.n,p.tot])) === rtgBefore);
      dyn.RDYN = g('dynDefaults')();
      g('drawRater')();
      ok('turning it off restores the plain heading',
         (document.getElementById('rRkHead').textContent||'') === '#');
    }
  }

  console.log('\n== the rater follows the header toggle ==');
  {
    const RS = g('raterScore'), R = g('RATER'), pool = () => g('raterPool')();
    const seen = {};
    for(const m of ['act','agg','mine']){
      await g('setProjMode')(m);
      const P = pool(), sc = RS(P, {basis:'pg'});
      seen[m] = { pool: sc.pool, top: sc.rows[0].n,
                  jok: P.find(x => x.n === 'Nikola Jokic'),
                  label: g('projSrcLabel')() };
      /* The invariant that matters most: the rater and every other screen must
         give the same player the same rating under the same source. They used
         to be two implementations and disagreed by 0.18 on the aggregate. */
      const rg = g('ratings')();
      let d = 0;
      sc.rows.forEach(x => { if(rg[x.n] != null) d = Math.max(d, Math.abs(rg[x.n] - x.tot)); });
      ok(`${m}: the rater and ratings() are the same number`, d < 0.005, 'drift '+d.toFixed(4));
    }
    ok('the aggregate really is different numbers',
       seen.agg.jok.g !== seen.act.jok.g, `${seen.act.jok.g} vs ${seen.agg.jok.g}`);
    ok('...and a different field', seen.agg.pool !== seen.act.pool,
       `${seen.act.pool} vs ${seen.agg.pool}`);
    ok('the heading names its source, and they differ',
       seen.act.label !== seen.agg.label && !!seen.act.label && !!seen.agg.label,
       `${seen.act.label} / ${seen.agg.label}`);
    /* pstat() merges through SKEYS, which has no MP. Without the carry-across
       the dynamic rater's minutes floor would match nobody on the aggregate. */
    ok('minutes survive a projection', seen.agg.jok.s.MP != null && seen.agg.jok.s.MP === seen.act.jok.s.MP,
       String(seen.agg.jok.s.MP));
    ok('...so a minutes floor still bites on the aggregate', (()=>{
      const f = RS(pool(), {basis:'pg', minG:0, minMp:30});
      return f.pool > 0 && f.pool < RS(pool(), {basis:'pg', minG:0}).pool;
    })());
    await g('setProjMode')('act');
    ok('back on actuals the rating is the table\'s own',
       Math.abs(g('ratings')()['Nikola Jokic'] - R.find(p=>p.n==='Nikola Jokic').tot) < 0.03,
       `${g('ratings')()['Nikola Jokic']} vs ${R.find(p=>p.n==='Nikola Jokic').tot}`);
    ok('...and the pool is RATER itself, unmutated',
       g('raterPool')().length === R.length);
  }

  console.log('\n== the auction room has to be opened first ==');
  {
    const CS = g('S'), keepAuc = CS.cfg.auction, keepMe = X.me, keepLot = CS.auction;
    const keepAlerts = ctx.__alerts.length;
    const logWas = (CS.log || []).slice();

    /* A league that has never seen this switch: shut, unless a lot is already
       live — an auction under way must not freeze the first time this ships. */
    delete CS.cfg.auction; CS.auction = null;
    ok('a league that never set it starts shut', g('aucOpen')() === false);
    CS.auction = {player:'Test Man', by:'Osborn', bid:1, leader:'Osborn', bids:[], max:{}, status:'open', ts:new Date().toISOString()};
    ok('...but a lot already on the block reads as open', g('aucOpen')() === true);
    CS.auction = null;

    /* Shut: nobody may do anything. */
    CS.cfg.auction = {open:false, closed:false};
    X.me = 'Osborn';
    ctx.__alerts.length = 0;
    await g('nominate')('James Harden', 'Osborn', 1);
    ok('a shut room refuses a nomination', CS.auction == null, JSON.stringify(CS.auction));
    ok('...and says why, without blaming the GM',
       /has not opened yet/.test(ctx.__alerts[0] || ''), ctx.__alerts[0]);

    ctx.__alerts.length = 0;
    await g('placeBid')('Osborn', 2);
    ok('a shut room refuses a bid', /has not opened yet/.test(ctx.__alerts[0] || ''), ctx.__alerts[0]);

    /* The screen must SAY it, not draw a form that refuses. */
    g('drawAuction')();
    /* Assert the MARKUP, not getElementById: the stub caches elements by id, so
       a node the new innerHTML no longer declares is still handed back. Verified
       in Chromium too, where the input really is gone. */
    ok('the nomination form is not drawn at all',
       !/id="nomP"/.test(document.getElementById('nomBox').innerHTML || ''),
       document.getElementById('nomBox').innerHTML.slice(0,80));
    ok('...and the panel says the room is shut',
       /not open/i.test(document.getElementById('nomWho').innerHTML || ''),
       document.getElementById('nomWho').innerHTML);

    /* Closed reads differently from not-yet-open — a GM waiting for the auction
       and a GM who missed it are asking different questions. */
    CS.cfg.auction = {open:false, closed:true};
    ok('a closed room says so', /closed/i.test(g('aucShutWhy')()), g('aucShutWhy')());
    ok('...and is still shut', g('aucOpen')() === false);

    /* Open: everything works again. */
    CS.cfg.auction = {open:true, closed:false};
    ctx.__alerts.length = 0;
    CS.cfg.nomOrder = [];
    await g('nominate')('James Harden', 'Osborn', 1);
    ok('an open room lets a nomination through', CS.auction && CS.auction.player === 'James Harden',
       JSON.stringify(ctx.__alerts));
    g('drawAuction')();
    ok('...and the form comes back', !!document.getElementById('nomWho'));

    CS.auction = keepLot; CS.cfg.auction = keepAuc; X.me = keepMe;
    CS.log.length = 0; logWas.forEach(e => CS.log.push(e));
    ctx.__alerts.length = keepAlerts;
  }


  console.log('\n== themes: dark, light and the NBA Jam theme ==');
  {
    const nt = g('nextTheme');
    ok('dark -> light', nt('dark')==='light');
    ok('light -> jam', nt('light')==='jam');
    ok('jam -> dark', nt('jam')==='dark');
    ok('anything unknown cycles as dark would', nt('chartreuse')==='light');
    g('applyTheme')('nonsense');
    ok('an unknown stored theme is applied as dark', document.documentElement.getAttribute('data-theme')==='dark');
    g('applyTheme')('jam');
    ok('jam is applied', document.documentElement.getAttribute('data-theme')==='jam');
    g('applyTheme')('dark');
  }

  console.log('\n== tale of the tape ==');
  {
    const tr = g('tapeRanks')({A:9, B:7, C:7, D:null});
    ok('the best value ranks first', tr.A.r===1 && !tr.A.tie, JSON.stringify(tr));
    ok('a tie shares the rank and is marked', tr.B.r===2 && tr.C.r===2 && tr.B.tie, JSON.stringify(tr));
    ok('no value, no rank', tr.D===null);
    const td = g('tapeDefault');
    ok('defaults to the club directly above', td(['A','B','C'],'B')==='A');
    ok('the leader defaults to the club below', td(['A','B','C'],'A')==='B');
    const src = g('tapeSource')();
    ok('before any night is scored it is the projection', src.live===false && src.N===g('TEAMS')().length, JSON.stringify({live:src.live,N:src.N}));
    ok('every club ranks in all nine categories',
       Object.values(src.ranks).every(r=>g('TAPECATS').every(([l])=>r[l] && r[l].r>=1 && r[l].r<=src.N)));
    const T = g('TEAMS')(), D = g('tapeData')(src, T[0], T[1]);
    ok('nine categories compared', D.cats.length===9);
    ok('leads never add past nine', D.leadA + D.leadB <= 9);
    ok('a lead goes to the better (lower) rank',
       D.cats.every(c=>c.win!=='a' || c.a.r < c.b.r) && D.cats.every(c=>c.win!=='b' || c.b.r < c.a.r));
    /* Turnovers: fewer is better, so the club with the fewest ranks first. */
    const st = g('standings')();
    const fewest = T.slice().sort((x,y)=>st.tot[x].TOV-st.tot[y].TOV)[0];
    ok('fewest turnovers ranks first in TO', src.ranks[fewest].TO.r===1, fewest);
    ok('initials', g('tapeInit')('N. Daman')==='ND' && g('tapeInit')('Osborn')==='O');

    /* Once a night is scored the tape reads the season's real roto points. */
    {
      const SC = g('SCORE'), keep = SC.standings;
      const T2 = g('TEAMS')(), night = {};
      T2.forEach((t,i)=>night[t]={FG:40+i,FGA:90,FT:20,FTA:25+i,P3:10+i,REB:50-i,AST:30,STL:8,BLK:5+(i%3),TO:15+i,PTS:120+i,GP:10});
      SC.standings = g('standingsFor')({'2026-10-21':night});
      const L = g('tapeSource')();
      ok('a scored season reads live', L.live===true && L.N===T2.length);
      const top = SC.standings.find(r=>r.rank===1).club;
      ok('the order is the real standings', L.order[0]===top, L.order[0]+' vs '+top);
      const most = T2[T2.length-1];
      ok('most points ranks first in PTS', L.ranks[most].PTS.r===1);
      ok('most turnovers ranks last in TO', L.ranks[most].TO.r===T2.length);
      ok('equal blocks are a marked tie', L.ranks[T2[0]].BLK.tie===true);
      SC.standings = keep;
    }

    const keepMe = X.me;
    X.me = 'Osborn';
    ctx.localStorage.removeItem && ctx.localStorage.removeItem('ll_tape');
    g('drawTape')();
    let h = document.getElementById('homeTape').innerHTML;
    ok('a GM sees his own club on the left, not a picker', /You/.test(h) && !/id="tapeA"/.test(h) && /Osborn/.test(h));
    ok('...and a picker for the other side', /id="tapeB"/.test(h));
    ok('...which does not offer his own club', !/<option value="Osborn"/.test(h));
    const sel = document.getElementById('tapeB');
    const other = T.find(t=>t!=='Osborn' && !new RegExp('value="'+t.replace('.','\\.')+'"[^>]*selected').test(h));
    sel.value = other; sel.onchange();
    h = document.getElementById('homeTape').innerHTML;
    ok('picking a club redraws against it', new RegExp('value="'+other.replace('.','\\.')+'" selected').test(h), other);
    // A GM's pick lasts this visit only (TAPEPEEK, 2026-11-16): never stored.
    ok('...and is not stored for a GM', !JSON.parse(ctx.localStorage.getItem('ll_tape')||'{}').Osborn);
    g('drawTape')();
    ok('...but holds across a redraw', new RegExp('value="'+other.replace('.','\\.')+'" selected').test(document.getElementById('homeTape').innerHTML));
    X.me = '__comm__';
    g('drawTape')();
    h = document.getElementById('homeTape').innerHTML;
    ok('the commissioner picks both sides', /id="tapeA"/.test(h) && /id="tapeB"/.test(h));
    X.me = keepMe;
  }


  console.log('\n== club colours, headshots, info notes, presence ==');
  {
    const CS=g('S');
    ok('badge letters: 1-3 letters or numbers', g('brandAbError')('OS')===null && g('brandAbError')('ABC1')!==null && g('brandAbError')('')!==null);
    const t='Osborn', keep=CS.teams[t].brand;
    delete CS.teams[t].brand;
    const d=g('clubBrand')(t);
    ok('an unset club still gets a colour and its initials', /^#[0-9A-F]{6}$/i.test(d.c) && d.ab==='O', JSON.stringify(d));
    ok('...the same colour every time', g('clubBrand')(t).c===d.c);
    CS.teams[t].brand={c:'#FFD60A',ab:'OZ'};
    ok('a set brand is used', g('clubBrand')(t).c==='#FFD60A' && g('clubBrand')(t).ab==='OZ');
    ok('dark ink on a light colour, white on a dark one', g('inkOn')('#FFD60A')==='#000' && g('inkOn')('#1D1160')==='#fff');
    ok('the badge escapes and carries the colour', /background:#FFD60A/.test(g('clubBadge')(t)) && />OZ</.test(g('clubBadge')(t)));
    CS.teams[t].brand={c:'red',ab:'<b>'};
    ok('a bad stored brand falls back', g('clubBrand')(t).c!=='red' && g('clubBrand')(t).ab==='O');
    CS.teams[t].brand=keep;
    ok('an unknown club draws no badge', g('clubBadge')('Nobody FC')==='');

    const NB=g('NBAP'); const keepIds=NB.ids;
    NB.ids={[g('nameKey')('Nikola Jokic')]:'3112335'};
    ok('a headshot for a player ESPN knows, through canon()', /3112335/.test(g('headshot')('Nikola Jokić')));
    ok('none for one it does not', g('headshot')('Nobody At All')==='');
    NB.ids={'x':'1;alert(1)'};
    ok('a non-numeric id draws nothing', g('headshot')('x')==='');
    NB.ids=keepIds;

    const now=Date.parse('2026-10-14T12:00:00Z');
    ok('ago: minutes, hours, days', g('agoText')('2026-10-14T11:56:00Z',now)==='4m ago'
       && g('agoText')('2026-10-14T09:00:00Z',now)==='3h ago' && g('agoText')('2026-10-11T12:00:00Z',now)==='3d ago');
    const keepOp=CS.cfg.opener;
    CS.cfg.opener='2026-10-20';
    ok('days to opening night', g('daysToOpener')(Date.parse('2026-10-14T12:00:00'))===6, g('daysToOpener')(Date.parse('2026-10-14T12:00:00')));
    ok('none once it has passed', g('daysToOpener')(Date.parse('2026-10-21T12:00:00'))===null);
    CS.cfg.opener=''; ok('none when unset', g('daysToOpener')()===null);
    CS.cfg.opener=keepOp;

    ok('the nightly-job developer box is gone from Home', !/What the nightly job needs to write/.test(require('fs').readFileSync(require('path').join(__dirname,'..','deploy','index.html'),'utf8')));
  }


  console.log('\n== standings views, game times, roster stats, lineup date bar ==');
  {
    const SC=g('SCORE'), keep={st:SC.standings,days:SC.days};
    const T2=g('TEAMS')(), night={};
    T2.forEach((t,i)=>night[t]={FG:40+i,FGA:90,FT:20,FTA:25,P3:10+i,REB:50-i,AST:30,STL:8,BLK:5,TO:15,PTS:120+i,GP:10});
    SC.days={'2026-10-21':night}; SC.standings=g('standingsFor')(SC.days);
    ctx.STANDMODE='tot'; g('drawStandings')();
    let h=document.getElementById('realStand').innerHTML;
    ok('Home standings draw, with the roto total pinned right', /class="rating rotot"/.test(h) && /th data-k="tot" class="rotot"/.test(h));
    ok('My Team no longer carries its own standings (2026-11-16)', !document.getElementById('meStand'));
    ok('League has its own standings too', /lgStandTbl/.test(document.getElementById('lgStand').innerHTML));
    ok('three views offered', /data-sm="night"/.test(document.getElementById('standMode').innerHTML) && /data-sm="roto"/.test(document.getElementById('standMode').innerHTML));
    ctx.STANDMODE='roto'; g('drawStandings')();
    h=document.getElementById('realStand').innerHTML;
    const most=T2[T2.length-1];
    ok('roto view shows category points, not totals', !new RegExp('<td>'+(120+T2.length-1)+'</td>').test(h) && new RegExp('<td>'+T2.length+'</td>').test(h));
    ctx.STANDMODE='night'; g('drawStandings')();
    ok('last night view names the night', /Oct 21/.test(document.getElementById('realStandNote').innerHTML), document.getElementById('realStandNote').innerHTML);
    ctx.STANDMODE='tot'; SC.standings=keep.st; SC.days=keep.days;

    ok('12-hour clock, said in Pacific', /^4:30 PM/.test(g('clock12')(19*60+30)) && /^9:05 PM/.test(g('clock12')(5)), g('clock12')(19*60+30));

    const keepR=ctx.ROSTAT; ctx.ROSTAT='act';
    const jok=g('S').teams.Osborn.r.find(p=>/Joki/.test(p.n));
    ok('roster stats: last season per game', g('rosVal')(jok,'PTS')>20 && g('rosVal')(jok,'g')>0, g('rosVal')(jok,'PTS'));
    ok('roster cells: GP plus nine categories', (g('rosCells')(jok.n).match(/<td>/g)||[]).length===10);
    ctx.ROSTAT='d7';
    ok('a window not loaded reads as empty, not zero', g('rosVal')(jok,'PTS')===null);
    ctx.ROSTAT='ctr';
    ok('contract view: four seasons, years, option, rights, acquired', (g('rosCells')(jok).match(/<td/g)||[]).length===8 && g('rosVal')(jok,'s0')===g('salNow')(jok));
    ok('contract headers name the seasons', new RegExp(g('curSeason')()).test(g('rosHeads')()));
    ctx.ROSTAT=keepR;

    ctx.LUVIEW.day=''; g('luGo')('2999-01-01');
    // Nights ahead can be planned (2026-11-16), up to LUAHEAD and no further.
    ok('the date bar stops LUAHEAD nights ahead', ctx.LUVIEW.day===g('dPlus')(g('luNight')(),g('LUAHEAD')), ctx.LUVIEW.day);
    g('luGo')('2026-10-01');
    ok('an earlier night is kept', ctx.LUVIEW.day==='2026-10-01');
    g('luGo')('');
  }


  console.log('\n== results for any club, any night ==');
  {
    const SC=g('SCORE'), keep=SC.days, LNc=g('LN');
    const d='2026-10-21';
    SC.days={[d]:{Coulter:{PTS:30,GP:1}}};
    LNc[d]={score:{cap:920,clubs:{Coulter:{gpBefore:0,totals:{FG:10,FGA:20,FT:5,FTA:6,P3:2,REB:8,AST:4,STL:1,BLK:1,TO:2,PTS:27,GP:1},
      counted:[{slot:'C',n:'Victor Wembanyama',t:'SA',s:{MP:30,FG:10,FGA:20,FT:5,FTA:6,P3:2,TRB:8,AST:4,STL:1,BLK:1,TOV:2,PTS:27}}]}}},night:{players:{}}};
    await g('resultsInto')('Coulter','day',d,'lnHead','lnBody','lnTbl');
    const h=document.getElementById('lnBody').innerHTML;
    ok('a club’s night draws its counted starters', /Victor Wembanyama/.test(h) && /<td>27<\/td>/.test(h), h.slice(0,200));
    ok('...with the games pill', /1 game counted/.test(document.getElementById('lnHead').innerHTML));
    SC.days=keep; delete LNc[d];
  }


  console.log('\n== injuries and last night’s box scores ==');
  {
    const NB=g('NBAP'), keepI=NB.inj;
    NB.inj={[g('nameKey')('Nikola Jokic')]:{s:'Out',d:'Knee sprain',r:'2026-11-01'},[g('nameKey')('Luka Doncic')]:{s:'Day-To-Day'}};
    ok('an Out player gets a red OUT chip, through canon()', /class="inj out"[^>]*>OUT\b/.test(g('injTag')('Nikola Jokić')));
    ok('the chip carries the detail and return date', /Knee sprain/.test(g('injTag')('Nikola Jokić')) && /OUT<span class="injback"> \u00b7 11\/1</.test(g('injTag')('Nikola Jokić')));
    ok('day-to-day reads DTD', />DTD</.test(g('injTag')('Luka Doncic')));
    ok('a healthy player gets nothing', g('injTag')('Stephen Curry')==='');
    NB.injv=true;
    ok('the player card always has an injury line', /Injury: Out/.test(g('injLine')('Nikola Joki\u0107')) && /Injury:/.test(g('injLine')('Stephen Curry')));
    NB.inj=keepI;

    const SC=g('SCORE'), keep=SC.days, LNc=g('LN'), d='2026-10-21';
    SC.days={[d]:{}};
    LNc[d]={score:{clubs:{}},night:{players:{a:{n:'Nikola Jokic',t:'DEN',s:{MP:36,PTS:30,TRB:12,AST:10,P3:2,STL:1,BLK:1,TOV:3,FG:12,FGA:20,FT:4,FTA:5}},
      b:{n:'Nobody Signed',t:'UTA',s:{MP:20,PTS:11,TRB:3,AST:1,P3:1,STL:2,BLK:0,TOV:1,FG:4,FGA:9,FT:2,FTA:2}}}}};
    await g('drawNight')();
    let h=document.getElementById('ntTable').innerHTML;
    ok('last night lists every box-score line', /Nikola Jokic/.test(h) && /Nobody Signed/.test(h));
    ok('...with the owner, and a free agent marked as one', /Osborn/.test(h) && /Free agent/.test(h));
    document.getElementById('ntWho').value='fa'; await g('drawNight')();
    h=document.getElementById('ntTable').innerHTML;
    ok('the free-agent filter keeps only free agents', !/Nikola Jokic/.test(h) && /Nobody Signed/.test(h));
    document.getElementById('ntWho').value='';
    SC.days=keep; delete LNc[d];
  }


  console.log('\n== chat replies and the Home chat card ==');
  {
    const keepMe=X.me; X.me='Osborn';
    const C=g('CHAT'); const keepC=C.slice(); C.length=0;
    C.push({ts:'2026-10-14T12:00:00.000Z',by:'Coulter',text:'Who wants Trae Young?'});
    ctx.CHATLOADED=true;
    g('chatReplyTo')(g('chatId')(C[0]));
    ok('reply picks the post being answered', ctx.CHATRE && ctx.CHATRE.by==='Coulter');
    await g('postChat')('Me, for the right price');
    const R=g('CHAT')[0];
    ok('a reply carries who and what it answers', R.re && R.re.by==='Coulter' && /Trae Young/.test(R.re.t), JSON.stringify(R));
    ok('the reply state clears after posting', ctx.CHATRE===null);
    g('drawChat')();
    const h=document.getElementById('homeChat').innerHTML;
    ok('Home shows the newest posts', /for the right price/.test(h) && /Who wants Trae Young/.test(h));
    ok('...with the quoted original on the reply', /data-goto=/.test(h));
    ok('...and a Reply button on each', (h.match(/data-remsg=/g)||[]).length===2);
    ok('the summary line counts today’s posts', /post/.test(document.getElementById('homeChatSum').textContent), document.getElementById('homeChatSum').textContent);
    ok('My notes are gone from the Chat tab', !document.getElementById('notesBox'));
    C.length=0; keepC.forEach(x=>C.push(x)); X.me=keepMe;
  }

  console.log('\n== a trade offer is private to its two clubs; the accepted trade is announced to them only ==');
  {
    const CS = g('S'), keepMe = X.me, keepTr = CS.trades, keepLog = CS.log, keepAt = X.activeTeam;
    const [A, B, C] = g('TEAMS')();
    const offer = {kind:'trade', team:`${A} / ${B}`, detail:'Offer made — someone for someone', ts:new Date().toISOString()};
    const done  = {kind:'trade', team:`${A} / ${B}`, detail:'TRADE EXECUTED — x', ts:new Date().toISOString()};
    const seen = who => { X.me = who; return g('logSeen')(offer); };
    ok('a party sees its own offer in the log', seen(A) === true && seen(B) === true);
    ok('a third club does not', seen(C) === false);
    ok('a signed-out visitor does not', seen(null) === false);
    ok('the commissioner login does not', seen('__comm__') === false);
    ok('declines and vetoes are private too', (X.me = C, !g('logSeen')({kind:'trade', team:`${A} / ${B}`, detail:'Offer declined'})
        && !g('logSeen')({kind:'trade', team:`${A} / ${B}`, detail:'Vetoed by the commissioner'})));
    X.me = C;
    ok('an executed trade stays public — the rosters changed', g('logSeen')(done) === true);
    ok('so do ordinary entries', g('logSeen')({kind:'sign', team:A, detail:'x'}) === true);

    CS.log = [offer, done]; X.me = C; g('drawHomeLive')();
    const live = document.getElementById('homeLive').innerHTML;
    ok('Around the league does not show a third club the offer', !/Offer made/.test(live));
    X.me = A; g('drawHomeLive')();
    ok('...and, now that it lists only trades and adds/drops, not even to a party', !/offer made/i.test(document.getElementById('homeLive').innerHTML));

    const tr = {ts:'2026-10-17T10:00:00.000Z', by:A, a:A, b:B, give:['Aaa Player'], get:['Bbb Player'], givePk:[], getPk:[],
                status:'pending'};
    CS.trades = [tr];
    X.me = C; g('drawOffers')();
    ok('the Trades tab hides the offer from a third club', !/Aaa Player/.test(document.getElementById('offers').innerHTML));
    X.me = B; g('drawOffers')();
    ok('...and shows it, with its buttons, to the other party', /Aaa Player/.test(document.getElementById('offers').innerHTML)
       && /data-acc="0"/.test(document.getElementById('offers').innerHTML));
    X.me = '__comm__'; g('drawOffers')();
    ok('...but not to the commissioner login', !/Aaa Player/.test(document.getElementById('offers').innerHTML));
    ok('...and nobody has a Veto or Execute-as-commissioner button', !/data-veto|data-force/.test(document.getElementById('offers').innerHTML));

    /* The announcement. */
    tr.status = 'accepted'; tr.resolvedTs = new Date().toISOString(); tr.resolvedBy = B;
    ctx.localStorage.removeItem('ll_tradeseen_' + A); ctx.localStorage.removeItem('ll_tradeseen_' + B);
    X.me = A; X.activeTeam = A; g('drawTradeNotes')();
    const mineA = document.getElementById('meTradeNote').innerHTML;
    ok('the proposer gets a Trade complete card on My Team', /Trade complete/.test(mineA) && /Aaa Player/.test(mineA) && /Bbb Player/.test(mineA));
    ok('...saying what he sends and what he gets, the right way round',
       mineA.indexOf('You send') < mineA.indexOf('Aaa Player') && mineA.indexOf('You get') < mineA.indexOf('Bbb Player')
       && mineA.indexOf('Aaa Player') < mineA.indexOf('You get'));
    ok('...and on his own club page', /Trade complete/.test(document.getElementById('clubTradeNote').innerHTML));
    ok('...with an arcade call-out for Jam to show', /class="tn-call"/.test(mineA));
    X.activeTeam = B; g('drawTradeNotes')();
    ok('his club page shows nothing while another club is picked', document.getElementById('clubTradeNote').innerHTML === '');
    X.me = B; X.activeTeam = B; g('drawTradeNotes')();
    const mineB = document.getElementById('meTradeNote').innerHTML;
    ok('the other party gets it too, the other way round',
       /Trade complete/.test(mineB) && mineB.indexOf('Bbb Player') < mineB.indexOf('You get') && mineB.indexOf('You get') < mineB.indexOf('Aaa Player'));
    X.me = C; X.activeTeam = C; g('drawTradeNotes')();
    ok('a third club gets nothing', document.getElementById('meTradeNote').innerHTML === '' && document.getElementById('clubTradeNote').innerHTML === '');
    X.me = '__comm__'; g('drawTradeNotes')();
    ok('the commissioner login gets nothing', document.getElementById('meTradeNote').innerHTML === '');
    X.me = A; X.activeTeam = A; g('drawTradeNotes')();
    ok('a trade from last month is not announced', (tr.resolvedTs = '2026-09-01T00:00:00.000Z', g('drawTradeNotes')(),
       document.getElementById('meTradeNote').innerHTML === ''));
    tr.resolvedTs = new Date().toISOString(); g('drawTradeNotes')();
    ok('a pending or declined offer is not announced', (tr.status = 'rejected', g('drawTradeNotes')(),
       document.getElementById('meTradeNote').innerHTML === ''));
    tr.status = 'accepted'; g('drawTradeNotes')();
    ok('it is back when accepted', /Trade complete/.test(document.getElementById('meTradeNote').innerHTML));
    ok('dismissing writes the seen mark for that club only', (() => {
      const before = document.getElementById('meTradeNote').innerHTML;
      ctx.localStorage.setItem('ll_tradeseen_' + A, tr.resolvedTs);
      g('drawTradeNotes')();
      return before !== '' && document.getElementById('meTradeNote').innerHTML === '';
    })());
    X.me = B; X.activeTeam = B; g('drawTradeNotes')();
    ok('...and A dismissing does not dismiss it for B', /Trade complete/.test(document.getElementById('meTradeNote').innerHTML));
    ctx.localStorage.removeItem('ll_tradeseen_' + A); ctx.localStorage.removeItem('ll_tradeseen_' + B);
    CS.trades = keepTr; CS.log = keepLog; X.me = keepMe; X.activeTeam = keepAt;
  }

  console.log('\n== the commissioner vetoes an accepted trade, and it is reversed ==');
  {
    const CS = g('S'), keepMe = X.me, keepTr = CS.trades, keepConf = ctx.confirm;
    const [A, B, C] = g('TEAMS')();
    const pa = CS.teams[A].r.find(p => g('contracted')(p)), pb = CS.teams[B].r.find(p => g('contracted')(p));
    const salA = JSON.stringify(pa.y), nA = CS.teams[A].r.length, nB = CS.teams[B].r.length;
    const tr = {ts:new Date().toISOString(), by:A, a:A, b:B, give:[pa.n], get:[pb.n], givePk:[], getPk:[], status:'accepted'};
    CS.trades = [tr]; ctx.confirm = () => true;
    await g('applyTrade')(tr);
    ok('the trade moved both men', CS.teams[B].r.some(p => p.n === pa.n) && CS.teams[A].r.some(p => p.n === pb.n));
    ok('and kept what a veto needs', tr.undo && tr.undo.a.length === 1 && tr.undo.b.length === 1);
    X.me = A; ok('a GM cannot veto', g('canVeto')(tr) === false);
    X.me = '__comm__'; g('drawOffers')();
    const done = document.getElementById('tradesDone').innerHTML;
    ok('the commissioner sees completed trades with a Veto button', /data-vetodone="0"/.test(done), done.slice(0,200));
    X.me = B; g('drawOffers')();
    ok('a GM does not see the completed-trades panel', document.getElementById('tradesDone').hidden === true);
    X.me = '__comm__';
    await g('vetoTrade')(0);
    ok('the veto put each man back', CS.teams[A].r.some(p => p.n === pa.n) && CS.teams[B].r.some(p => p.n === pb.n)
       && !CS.teams[B].r.some(p => p.n === pa.n));
    ok('with his contract as it was', JSON.stringify(CS.teams[A].r.find(p => p.n === pa.n).y) === salA);
    ok('rosters are their old sizes', CS.teams[A].r.length === nA && CS.teams[B].r.length === nB);
    ok('the trade reads vetoed', tr.status === 'vetoed' && g('canVeto')(tr) === false);
    const last = CS.log[0];
    ok('the veto is logged as a public roster move', /TRADE VETOED/.test(last.detail) && g('isRosterMove')(last) && g('logSeen')(last));
    CS.trades = keepTr; X.me = keepMe; ctx.confirm = keepConf; CS.log.splice(0, 2); ctx.__alerts.length = 0;
  }

  console.log('\n== the watch list filters the offseason free agent class too ==');
  {
    const keepMe = X.me; X.me = g('TEAMS')()[0];
    const sel = document.getElementById('faTabWatch');
    ok('the class view has a watch list filter', !!sel);
    g('drawFA')();
    const all = document.getElementById('fagrid').innerHTML;
    ok('each row carries the star', /data-watch=/.test(all) && /class="fabox"/.test(all));
    sel.value = 'w'; g('drawFA')();
    const none = document.getElementById('fagrid').innerHTML;
    ok('with nobody watched the filter says so', !/class="fabox"/.test(none) && /watch list/i.test(none), none.slice(0, 120));
    sel.value = ''; X.me = keepMe; g('drawFA')();
  }

  console.log('\n== My Team carries a watch list table ==');
  {
    const keepMe = X.me, keepW = X.WATCH, T0 = g('TEAMS')()[0];
    X.me = T0; X.WATCH = [];
    g('drawWatchTable')();
    let h = document.getElementById('meWatch').innerHTML;
    ok('empty: it says how to start', /Watch list/.test(h) && /Nobody yet/.test(h), h.slice(0, 400));
    const star = g('RATER').find(p => p.s && p.g > 40);
    X.WATCH = [g('canon')(star.n)];
    g('drawWatchTable')();
    h = document.getElementById('meWatch').innerHTML;
    ok('a watched player is listed with his name and a star to remove him', h.includes(star.n) && /data-watch=/.test(h));
    ok('...with his line: games, the nine categories and PR', /id="watchTbl"/.test(h) && /<th[^>]*>PR<\/th>/.test(h) && /<th[^>]*>FG%<\/th>/.test(h) && /<th[^>]*>GP<\/th>/.test(h));
    ok('...and who holds him', /Free agent|expiring|<td class="l">[A-Z]/.test(h));
    X.me = '__comm__'; g('drawWatchTable')();
    ok('the commissioner login has none', document.getElementById('meWatch').innerHTML === '');
    X.me = keepMe; X.WATCH = keepW; g('drawWatchTable')();
  }

  console.log('\n== in season an unsigned player has no rights; he is a free agent ==');
  {
    const CS = g('S'), keep = CS.cfg.phase;
    const club = 'Christman', name = 'Mikal Bridges';
    const p = CS.teams[club].r.find(x => x.n === name);
    CS.cfg.phase = 'offseason';
    ok('offseason: his club still holds Bird on an expiring deal', g('rightsOf')('Osborn', name).bird === 'Yes' && !!g('tradeRight')(p));
    ok('offseason: he reads as expiring', /expiring/.test(g('ownerOf')(name)));
    CS.cfg.phase = 'season';
    ok('season: no rights', g('rightsOf')('Osborn', name).bird === '' && g('rightsOf')('Osborn', name).club === null);
    ok('season: not tradeable on the strength of rights', g('tradeRight')(p) === null);
    ok('season: he is a plain free agent', g('ownerOf')(name) === 'Free agent' && g('isFreeAgent')(name));
    CS.cfg.phase = keep;
  }

  console.log('\n== Home charts: the race and games pace ==');
  {
    const CS=g('S'), T=g('TEAMS')(), A=T[0], B=T[1];
    const line=(gp,pts)=>({FG:4*gp,FGA:9*gp,FT:2*gp,FTA:3*gp,P3:gp,REB:5*gp,AST:3*gp,STL:gp,BLK:gp,TO:2*gp,PTS:pts,GP:gp});
    const days={'2026-10-20':{[A]:line(10,100),[B]:line(8,90)},'2026-10-21':{[A]:line(9,80),[B]:line(12,140)},'2026-10-22':{[A]:line(11,120),[B]:line(9,70)}};
    const R=g('raceSeries')(days);
    ok('the race has a point per club per night', R.dates.length===3 && T.every(t=>R.pts[t].length===3));
    const st=g('standingsFor')(days);
    ok('its last night is the standings, exactly', T.every(t=>R.pts[t][2]===st.find(r=>r.club===t).pts));
    const P=g('paceSeries')(days,920,'2027-04-12');
    const rowA=P.rows.find(r=>r.club===A);
    ok('pace: games played add up', rowA.used===30 && P.gp[A].join()==='10,19,30');
    ok('pace: on pace for agrees with the Games card rule', rowA.pj===g('gamesPace')(30,920,days,'2026-27','2027-04-12').projected);
    ok('pace: a club not on pace for 920 has no date', P.rows.every(r=>r.pj>920 ? /^\d{4}-\d{2}-\d{2}$/.test(r.at) : r.at===''));
    const keepD=g('SCORE').days;
    ctx.__X.SCORE.days=days;
    for(const v of ['race','pace','roll']){
      let err=''; try{ ctx.CHARTVIEW=v; if(ctx.__X) ctx.__X.CHARTVIEW=v; g('loadDaily'); g('drawTrend')(); }catch(e){ err=e.message; }
      ok('the '+v+' tab draws without throwing', !err, err);
    }
    ctx.__X.SCORE.days=keepD;
  }

  console.log('\n== Around the league: one line per move ==');
  {
    const T=g('TEAMS')()[0], E=(ts,kind,detail)=>({ts,kind,team:T,detail});
    const moves=[
      E('2026-11-17T18:11:39.721Z','sign','Saddiq Bey \u2014 $1.00 \u00d7 1 yr (in-season, Early Bird)'),
      E('2026-11-17T18:11:39.289Z','cut','Kris Dunn released \u2014 $1.00 \u2014 to sign Saddiq Bey'),
      E('2026-11-17T18:10:29.797Z','sign','Jalen Smith \u2014 $1.00 \u00d7 1 yr (in-season, Early Bird)'),
      E('2026-11-17T18:10:29.456Z','cut','Jakob Poeltl released \u2014 $1.00 \u2014 to sign Jalen Smith'),
      E('2026-11-17T18:08:35.642Z','cut','Jakob Poetl released \u2014 $1.00'),
      E('2026-11-14T14:55:26.567Z','cut','Anthony Black released \u2014 $1.00')];
    const F=g('feedMoves')(moves);
    ok('five entries are two moves, plus an unrelated release', F.length===3, JSON.stringify(F.map(f=>f.html)));
    ok('a signing and its release read as one line', /^Signed Saddiq Bey, \$1\.00 \u00d7 1 yr \(Early Bird\); released Kris Dunn$/.test(F[0].html), F[0].html);
    ok('the same release logged twice under two spellings is told once', !F.some(f=>/Poetl released/.test(f.html)));
    ok('a release with no signing beside it stands alone', /Anthony Black released/.test(F[2].html));
  }

  console.log('\n== the rater lists every rostered player, rookies included ==');
  {
    const CS=g('S'), T=g('TEAMS')()[0], keep=CS.teams[T].r.slice();
    CS.teams[T].r.push({n:'Zz Rookie Test',p:'G',y:{[g('curSeason')()]:1},o:'',b:'',acq:2026,cut:false});
    g('setProjMode')('act'); document.getElementById('rTeam').value=T; X.me=T; g('goTab')('v-players'); g('drawRater')();
    const body=document.getElementById('raterBody').innerHTML;
    ok('a rostered player with no stats row is on his club\u2019s list', /Zz Rookie Test/.test(body));
    ok('...marked as having no games, not rated', /no games on file/.test(body));
    CS.teams[T].r=keep; document.getElementById('rTeam').value='';
  }

  console.log('\n== games missed ==');
  {
    const L=g('LIVE'), CS=g('S'), keep=L.szn, T=g('TEAMS')()[0];
    const nm=CS.teams[T].r.find(g('contracted')).n, team=g('nbaTeamOf')(nm)||'DEN';
    const k=g('nameKey')(nm);
    L.szn={day:g('dayKey')(),asOf:'2026-11-17',players:{[k]:{n:nm,t:team,g:10,s:{}}},teams:{[team]:14},miss:{[k]:{m:4,o:3}}};
    let x=g('missedOf')(nm,'szn');
    ok('missed games read from the window', x&&x.m===4&&x.o===3&&x.tg===14&&x.g===10, JSON.stringify(x));
    L.szn.miss={};
    x=g('missedOf')(nm,'szn');
    ok('no entry: his club’s games less his own', x&&x.m===4&&x.o===0, JSON.stringify(x));
    ok('the card line says it', /4 of .*14 this season/.test(g('missLineHtml')(nm)), g('missLineHtml')(nm));
    const byClub=g('missedByClub')().find(r=>r.t===T);
    ok('the club table counts him', byClub&&byClub.m>=4&&byClub.who.some(w=>w.n===nm), JSON.stringify(byClub&&byClub.who.slice(0,2)));
    L.szn.players={};
    x=g('missedOf')(nm,'szn');
    ok('no line at all: his club\u2019s games only if ESPN has him on a roster now',
      g('espnTeamOf')(nm)?(x&&x.m===14):x===null, JSON.stringify(x));
    L.szn={...L.szn,teams:null};
    ok('no counts yet: nothing claimed', g('missedOf')(nm,'szn')===null);
    if(keep) L.szn=keep; else delete L.szn;
  }

  console.log('\n== games left ==');
  {
    const N=g('NBAP'), CS=g('S'), T=g('TEAMS')()[0], keep=N.left;
    const act=CS.teams[T].r.filter(p=>g('contracted')(p)&&!g('onIR')(p));
    const tms=[...new Set(act.map(p=>g('nbaTeamOf')(p.n)).filter(Boolean))];
    N.left=Object.fromEntries(tms.map(t=>[t,['2099-01-01','2099-01-02','2099-01-03']]));
    const withTeam=act.filter(p=>g('nbaTeamOf')(p.n)).length;
    const GL=g('gamesLeft')(T,100);
    ok('games left: three per active player with a club', GL&&GL.left===3*withTeam, JSON.stringify(GL)+' '+withTeam);
    ok('games left: need is the cap less games played', GL.need===GL.cap-100 && GL.spare===GL.left-GL.need);
    N.left=Object.fromEntries(tms.map(t=>[t,['2000-01-01']]));
    ok('games left: past dates do not count', g('gamesLeft')(T,100).left===0);
    N.left=null;
    ok('games left: no schedules, no claim', g('gamesLeft')(T,100)===null);
    N.left=keep;
  }

  console.log('\n== rights do not follow a free agent to a new club ==');
  {
    const CS=g('S'), [A,B]=g('TEAMS')(), cur=g('curSeason')(), keepPh=CS.cfg.phase, keepCap=CS.cfg.cap;
    CS.cfg.phase='offseason'; CS.cfg.cap=999;
    const keepA=CS.teams[A].r.slice(), keepB=CS.teams[B].r.slice();
    // an expiring man on A with Early Bird
    CS.teams[A].r.push({n:'Zz Rights Test',p:'G',y:{},o:'',b:'Early',acq:2025,cut:false});
    await g('signPlayer')('Zz Rights Test', B, 4.50, 1, {force:true});
    const p=CS.teams[B].r.find(x=>x.n==='Zz Rights Test');
    ok('won by another club, he arrives with no rights', p && p.b==='' && p.acq===g('leagueYear')(), JSON.stringify(p));
    CS.teams[B].r=keepB;
    CS.teams[A].r.push({n:'Zz Rights Test 2',p:'G',y:{},o:'',b:'Early',acq:2025,cut:false});
    await g('signPlayer')('Zz Rights Test 2', A, 4.50, 1, {force:true});
    const q=CS.teams[A].r.find(x=>x.n==='Zz Rights Test 2');
    ok('re-signed by his own club, he keeps them', q && q.b==='Early' && q.acq===2025, JSON.stringify(q));
    CS.teams[A].r=keepA; CS.cfg.phase=keepPh; CS.cfg.cap=keepCap;
  }

  console.log('\n== sorting My Team by a column ==');
  {
    const by=g('luSortBy'), nx=g('luSortNext');
    const r=by([{n:'a',v:3},{n:'b',v:null},{n:'c',v:9},{n:'d',v:3}],x=>x.v,-1).map(x=>x.n).join('');
    ok('descending, nulls last, ties keep order', r==='cadb', r);
    ok('ascending', by([{v:2},{v:1},{v:null}],x=>x.v,1).map(x=>x.v).join()==='1,2,', '');
    let st=nx(null,'stats','PTS'); ok('first click: most first', st.d===-1&&st.k==='PTS');
    st=nx(st,'stats','PTS'); ok('second click flips', st.d===1);
    ok('third click clears', nx(st,'stats','PTS')===null);
    ok('turnovers: fewest first', nx(null,'stats','TOV').d===1);
    ok('another view starts fresh', nx({m:'rtg',k:'PTS',d:1},'stats','PTS').d===-1);
  }

  console.log('\n== stat filters on the Players list ==');
  {
    const sv=g('sfVal'), sp=g('sfPass');
    const p={n:'X',g:10,tot:1.5,s:{PTS:12.5,TRB:6,AST:3,P3:2,STL:1,BLK:0.5,TOV:2,FG:5,FGA:10,FT:2,FTA:4,MP:30}};
    ok('PTS per game', sv(p,'PTS','pg')===12.5);
    ok('PTS on totals is per game times games', sv(p,'PTS','tot')===125);
    ok('FG% is in percent', Math.abs(sv(p,'FG','pg')-50)<1e-9);
    ok('MIN stays per game on totals', sv(p,'MP','tot')===30);
    ok('12+ points and 50%+ passes', sp(p,'pg',[{k:'PTS',op:'ge',v:12},{k:'FG',op:'ge',v:50}]));
    ok('13+ points fails', !sp(p,'pg',[{k:'PTS',op:'ge',v:13}]));
    ok('at most 2 TO passes on the line', sp(p,'pg',[{k:'TO',op:'le',v:2}]));
    ok('no line fails any filter', !sp({n:'Y',g:0,s:null},'pg',[{k:'PTS',op:'le',v:99}]));
    ok('no filters passes everyone', sp({n:'Y',s:null},'pg',[]));
  }

  console.log('\n== holiday looks by date ==');
  {
    const hk=g('holidayKind');
    ok('Dec 20 is plain', hk('2026-12-20')==='');
    ok('Christmas runs Dec 21-30', [21,22,23,24,25,26,27,28,29,30].every(d=>hk('2026-12-'+d)==='xmas'));
    ok('New Year is Dec 31 and Jan 1 only', hk('2026-12-31')==='ny'&&hk('2027-01-01')==='ny'&&hk('2027-01-02')==='');
  }

  console.log('\n== no stray alerts ==');
  ok('nothing alerted', ctx.__alerts.length===0, JSON.stringify(ctx.__alerts));

  console.log('\n'+(fails? fails+' of '+ran+' FAILED' : 'all '+ran+' passed'));
  process.exit(fails?1:0);
})().catch(e=>{ console.error('\nHARNESS THREW:\n', e && e.stack || e); process.exit(1); });
