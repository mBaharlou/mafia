// Konstantin: one-shot town revive, setup counts, and the eliminated-player role veil.
const test = require('node:test');
const assert = require('node:assert');
const G = require('./game');

function table(roles) {
  return {
    players: roles.map((role, i) => ({
      id: 'p' + i, name: 'P' + i, seat: i, role, team: G.ROLES[role].team,
      alive: true, silenced: false, hasGun: false, broughtBack: false,
      armor: role === 'pehlivan' ? 2 : role === 'nisanci' ? 1 : 0,
    })),
    night: 2, shieldUsed: false, shotsLeft: 2, doctorSelfUsed: false, doctorHistory: [],
    matadorLast: null, reviveUsed: false, konstantinUsed: false, gunGiven: false, gunUsed: false,
    guessesLeft: 1, fedaiUsed: false, deadSeen: false,
  };
}

const returnOpt = (g, id) => G.nightOptions(g, id).find(o => o.type === 'return');

test('setups: Konstantin replaces one masum at 9, 12 and 16', () => {
  for (const n of [9, 12, 16]) {
    const roles = G.SETUPS[n];
    assert.equal(roles.length, n);
    assert.equal(roles.filter(r => r === 'konstantin').length, 1, n + ' konstantin');
    assert.equal(roles.filter(r => G.ROLES[r].team === 'mafia').length, Math.floor(n / 3));
    assert.equal(roles.filter(r => G.ROLES[r].team === 'city').length, n - Math.floor(n / 3));
    const dealt = G.createGame(Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i })), () => 0);
    assert.equal(dealt.players.filter(p => p.role === 'konstantin').length, 1);
    assert.equal(G.ROLES.konstantin.team, 'city');
  }
  // 9 has no Vatandaş, so Susturucu's seat becomes Konstantin. Larger tables keep Susturucu.
  assert.equal(G.SETUPS[9].includes('susturucu'), false);
  assert.equal(G.SETUPS[9].filter(r => r === 'vatandas').length, 0);
  assert.ok(G.SETUPS[12].includes('susturucu'));
  assert.equal(G.SETUPS[12].filter(r => r === 'vatandas').length, 0);
  assert.ok(G.SETUPS[16].includes('susturucu'));
  // The 16-player list had three Vatandaş; one is Konstantin and two stay.
  assert.equal(G.SETUPS[16].filter(r => r === 'vatandas').length, 2);
});

test('Konstantin revives a voted-out or night-killed player, once, with their own role', () => {
  const g = table(['baba', 'konstantin', 'gozcu', 'doktor', 'matador']);
  G.resolveNight(g, { kill: 'p2' }); // shot at night
  g.players[3].alive = false; // voted out
  const opt = returnOpt(g, 'p1');
  assert.deepStrictEqual(opt.targets.slice().sort(), ['p2', 'p3']);
  assert.equal(opt.targets.includes('p0'), false);
  assert.deepStrictEqual(G.validAction(g, 'p1', 'return', 'p0'), null);
  assert.deepStrictEqual(G.validAction(g, 'p1', 'return', null), { target: null });

  G.resolveNight(g, { return: null }); // skip does not spend it
  assert.equal(g.konstantinUsed, false);
  assert.equal(g.players[3].alive, false);

  const r = G.resolveNight(g, { return: 'p3' });
  assert.equal(r.returned.id, 'p3');
  assert.equal(g.players[3].alive, true);
  assert.equal(g.players[3].role, 'doktor');
  assert.equal(g.players[3].team, 'city');
  assert.equal(g.konstantinUsed, true);
  assert.equal(G.nightAnnouncement(r, id => G.byId(g, id).name), 'Günaydın! Bu gece kimse ölmedi. P3 oyuna geri döndü.');
  assert.ok(G.speechOrder(g, 0).some(p => p.id === 'p3'));

  assert.equal(returnOpt(g, 'p1'), undefined);
  g.players[2].alive = false;
  const again = G.resolveNight(g, { return: 'p2' });
  assert.equal(again.returned, null);
  assert.equal(g.players[2].alive, false);
  assert.equal(g.konstantinUsed, true);
});

test('no eliminated players means the revive is unavailable', () => {
  const g = table(['konstantin', 'baba', 'vatandas']);
  assert.equal(returnOpt(g, 'p0'), undefined);
  assert.equal(G.validAction(g, 'p0', 'return', 'p2'), null);
  g.night = 1;
  g.players[2].alive = false;
  assert.deepStrictEqual(G.nightOptions(g, 'p0'), []);
});

test('a player brought back cannot be revived again', () => {
  const g = table(['konstantin', 'buyucu', 'gozcu', 'baba']);
  g.players[2].alive = false;
  G.resolveNight(g, { return: 'p2' });
  assert.equal(g.players[2].broughtBack, true);
  g.players[2].alive = false;
  g.konstantinUsed = false;
  assert.equal(returnOpt(g, 'p0'), undefined);
  assert.equal(G.nightOptions(g, 'p1').find(o => o.type === 'revive'), undefined);
  const r = G.resolveNight(g, { return: 'p2', revive: 'p2' });
  assert.equal(r.returned, null);
  assert.equal(r.revived, null);
  assert.equal(g.players[2].alive, false);
  assert.equal(g.konstantinUsed, false);
  assert.equal(g.reviveUsed, false);
});

test('Konstantin killed the same night still brings someone back, and the charge is spent', () => {
  const g = table(['baba', 'konstantin', 'gozcu', 'doktor']);
  g.players[2].alive = false;
  const r = G.resolveNight(g, { kill: 'p1', return: 'p2' });
  assert.equal(g.players[1].alive, false);
  assert.equal(g.players[2].alive, true);
  assert.equal(g.players[2].role, 'gozcu');
  assert.equal(g.konstantinUsed, true);
  assert.equal(G.konstantinVeil(g), false);
  const line = G.nightAnnouncement(r, id => G.byId(g, id).name);
  assert.equal(line, 'Günaydın! Bu gece P1 oyundan çıktı. P2 oyuna geri döndü.');
  assert.doesNotMatch(line, /Gözcü|MAFYA|Konstantin/);
});

test('a sniper shot at Konstantin does not cancel his revive', () => {
  const g = table(['nisanci', 'konstantin', 'vatandas', 'baba']);
  g.players[2].alive = false;
  G.resolveNight(g, { shot: 'p1', return: 'p2' });
  assert.equal(g.players[0].alive, false); // sniper hit a town role, so the sniper leaves
  assert.equal(g.players[1].alive, true);
  assert.equal(g.players[2].alive, true);
  assert.equal(g.players[2].role, 'vatandas');
  assert.equal(g.konstantinUsed, true);
});

test('Matador block cancels the revive and does not spend it', () => {
  const g = table(['matador', 'konstantin', 'vatandas', 'baba']);
  g.players[2].alive = false;
  const r = G.resolveNight(g, { block: 'p1', return: 'p2' });
  assert.equal(r.returned, null);
  assert.equal(g.players[2].alive, false);
  assert.equal(g.konstantinUsed, false);
  assert.ok(returnOpt(g, 'p1'));
});

test('bringing a mafia back keeps their role and does not announce the team', () => {
  const g = table(['konstantin', 'baba', 'matador']);
  g.players[2].alive = false;
  const r = G.resolveNight(g, { return: 'p2' });
  assert.equal(g.players[2].alive, true);
  assert.equal(g.players[2].role, 'matador');
  assert.equal(g.players[2].team, 'mafia');
  assert.equal(G.nightAnnouncement(r, () => 'Veli'), 'Günaydın! Bu gece kimse ölmedi. Veli oyuna geri döndü.');
});

test('veil is up only while Konstantin is alive and has not used the power', () => {
  const g = table(['konstantin', 'baba']);
  assert.equal(G.konstantinVeil(g), true);
  g.konstantinUsed = true;
  assert.equal(G.konstantinVeil(g), false);
  g.konstantinUsed = false;
  g.players[0].alive = false;
  assert.equal(G.konstantinVeil(g), false);
});

test('morning report: majority, uses per table, a miss spends nothing', () => {
  assert.deepStrictEqual([9, 12, 16].map(G.reportQuota), [2, 3, 4]);
  for (const [n, quota] of [[9, 2], [12, 3], [16, 4]]) {
    const dealt = G.createGame(Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i })), () => 0);
    assert.equal(dealt.reportsLeft, quota, n + ' reports');
  }

  const g = table(['baba', 'matador', 'kotudoktor', 'doktor', 'nisanci', 'buyucu', 'gozcu', 'konstantin', 'silahci']);
  g.reportsLeft = G.reportQuota(9);
  const yes = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['p' + i, true]));
  assert.equal(G.reportNeeded(9), 5);
  let miss = G.applyReport(g, yes(4));
  assert.equal(miss.passed, false);
  assert.equal(miss.counts, null);
  assert.equal(g.reportsLeft, 2);
  const hit = G.applyReport(g, yes(5));
  assert.equal(hit.passed, true);
  assert.equal(g.reportsLeft, 1);
  assert.deepStrictEqual(hit.counts, { city: 0, mafia: 0 });
  assert.deepStrictEqual(Object.keys(hit.counts).sort(), ['city', 'mafia']);

  // Two deaths: 7 alive, so the bar is 4, and a dead player's yes does not count.
  g.reportsLeft = 2;
  g.players[7].alive = false;
  g.players[8].alive = false;
  const short = { p7: true, p8: true, p0: true, p1: true, p2: true };
  const again = G.reportTally(g, short);
  assert.equal(again.living, 7);
  assert.equal(again.need, 4);
  assert.equal(again.yes, 3);
  assert.equal(again.passed, false);
  assert.equal(G.applyReport(g, short).passed, false);
  assert.equal(g.reportsLeft, 2);
  short.p3 = true;
  assert.equal(G.reportTally(g, short).passed, true);
});

test('morning report counts a revived player as alive and names nobody', () => {
  const g = table(['konstantin', 'baba', 'gozcu', 'doktor']);
  g.reportsLeft = 2;
  g.players[1].alive = false;
  g.players[2].alive = false;
  assert.deepStrictEqual(G.deadCounts(g), { city: 1, mafia: 1 });
  G.resolveNight(g, { return: 'p2' });
  assert.equal(g.players[2].alive, true);
  assert.equal(g.players[2].role, 'gozcu');
  const r = G.applyReport(g, { p0: true, p2: true });
  assert.equal(r.passed, true);
  assert.deepStrictEqual(r.counts, { city: 0, mafia: 1 });
  assert.equal(JSON.stringify(r.counts).includes('P'), false);
  assert.equal(JSON.stringify(r.counts).includes('gozcu'), false);
  assert.equal(g.reportsLeft, 1);
});

test('server payloads hide roles from eliminated players until the veil lifts', { timeout: 30_000 }, async () => {
  const { server, rooms, resetForTests } = require('./server');
  const { io: connect } = require('socket.io-client');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const once = (emitter, ev) => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout waiting for ' + ev)), 4000);
    emitter.once(ev, v => { clearTimeout(t); resolve(v); });
  });
  async function waitFor(fn, ms = 4000) {
    const start = Date.now();
    while (Date.now() - start < ms) {
      if (fn()) return;
      await wait(20);
    }
    throw new Error('timeout');
  }

  await new Promise((resolve, reject) => server.listen(0, err => err ? reject(err) : resolve()));
  const url = `http://127.0.0.1:${server.address().port}`;
  const clients = [];
  const client = () => {
    const c = connect(url, { forceNew: true, transports: ['websocket'], reconnection: false, timeout: 5000 });
    clients.push(c);
    return c;
  };
  const track = socket => {
    const box = { state: null };
    socket.on('state', s => { box.state = s; });
    return box;
  };

  try {
    const members = [];
    const host = client();
    const hostBox = track(host);
    const hostJoined = once(host, 'joined');
    host.emit('create', { name: 'P0', size: 9, characterId: 'fitil' });
    const first = await hostJoined;
    members.push({ socket: host, box: hostBox });
    for (let i = 1; i < 9; i++) {
      const c = client();
      const box = track(c);
      const joined = once(c, 'joined');
      c.emit('join', { name: 'P' + i, code: first.code, characterId: 'fitil' });
      await joined;
      members.push({ socket: c, box });
    }
    const room = rooms.get(first.code);
    room.start();
    clearTimeout(room.timer);
    await waitFor(() => members.every(m => m.box.state?.me?.role));

    const dead = members.find(m => m.box.state.me.team === 'mafia');
    const livingMafia = members.find(m => m !== dead && m.box.state.me.team === 'mafia');
    const town = members.find(m => m.box.state.me.team === 'city');
    const deadId = dead.box.state.myId;
    const deadPlayer = room.g.players.find(p => p.id === deadId);
    deadPlayer.alive = false;
    room.g.night = 2;
    room.phase = 'speech';
    room.log(deadId, 'Ali: 👍 MAFYA');
    room.mafiaChat = [{ name: 'Gizli', text: 'plan-xyz' }];

    const snap = async (mark) => {
      room.narrator = mark;
      room.broadcast();
      await waitFor(() => dead.box.state.narrator === mark && livingMafia.box.state.narrator === mark && town.box.state.narrator === mark);
    };
    const noSecrets = view => {
      assert.ok(view.players.every(p => p.role == null && p.team == null && p.broughtBack == null && !p.mate));
      assert.equal(view.me.role, null);
      assert.equal(view.me.team, null);
      assert.equal(view.me.hasGun, false);
      assert.deepStrictEqual(view.logs, []);
      assert.equal(view.mafiaChat, undefined);
      assert.equal(view.mafiaKill, undefined);
    };

    await snap('veil-on');
    noSecrets(dead.box.state);
    assert.equal(town.box.state.me.role, room.g.players.find(p => p.id === town.box.state.myId).role);
    assert.ok(town.box.state.players.every(p => p.id === town.box.state.myId || p.role == null));
    assert.equal(livingMafia.box.state.me.team, 'mafia');
    assert.ok(livingMafia.box.state.players.some(p => p.mate && p.id !== livingMafia.box.state.myId));
    assert.ok(livingMafia.box.state.mafiaChat.some(m => m.text === 'plan-xyz'));

    room.g.konstantinUsed = true;
    await snap('veil-used');
    assert.equal(dead.box.state.me.role, deadPlayer.role);
    assert.equal(dead.box.state.me.team, 'mafia');
    assert.deepStrictEqual(dead.box.state.logs, ['Ali: 👍 MAFYA']);
    assert.ok(dead.box.state.players.every(p => (p.id === deadId ? p.role === deadPlayer.role : p.role == null)));
    assert.ok(dead.box.state.players.every(p => !p.mate));
    assert.equal(dead.box.state.mafiaChat, undefined);

    room.g.konstantinUsed = false;
    room.g.players.find(p => p.role === 'konstantin').alive = false;
    await snap('veil-dead');
    assert.equal(dead.box.state.me.role, deadPlayer.role);
    assert.equal(dead.box.state.me.team, 'mafia');
    assert.ok(dead.box.state.players.every(p => (p.id === deadId ? p.role === deadPlayer.role : p.role == null)));
    assert.equal(dead.box.state.mafiaChat, undefined);

    const konstantin = room.g.players.find(p => p.role === 'konstantin');
    konstantin.alive = true;
    room.g.konstantinUsed = false;
    room.phase = 'over';
    room.winner = 'city';
    await snap('game-over');
    const roles = Object.fromEntries(room.g.players.map(p => [p.id, p.role]));
    assert.equal(dead.box.state.phase, 'over');
    assert.ok(dead.box.state.players.every(p => p.role === roles[p.id]));
    assert.equal(dead.box.state.me.role, deadPlayer.role);
    assert.equal(town.box.state.players.every(p => p.role === roles[p.id]), true);

    // Morning report on the same table: numbers only, revive drops the city count, 4 of 8 does not pass.
    for (const p of room.g.players) p.alive = true;
    const mafiaOut = room.g.players.find(p => p.team === 'mafia');
    const cityBack = room.g.players.find(p => p.team === 'city');
    mafiaOut.alive = false;
    cityBack.alive = false;
    cityBack.alive = true;
    room.g.reportsLeft = 2;
    room.startSeat = 0;
    room.deadReveal = null;
    room.poll = {};
    room.pollOpen = true;
    room.phase = 'poll';
    const livingSeats = room.g.players.filter(p => p.alive).map(p => room.players.find(s => s.id === p.id));
    assert.equal(livingSeats.length, 8);
    for (const s of livingSeats.slice(0, 4)) room.handle(s, 'poll', { yes: true });
    assert.equal(room.phase, 'poll');
    assert.equal(room.g.reportsLeft, 2);
    assert.equal(room.deadReveal, null);
    const deadSeat = room.players.find(s => s.id === mafiaOut.id);
    room.handle(deadSeat, 'poll', { yes: true });
    assert.notEqual(room.poll[mafiaOut.id], true);
    assert.equal(room.g.reportsLeft, 2);
    room.handle(livingSeats[4], 'poll', { yes: true });
    assert.equal(room.g.reportsLeft, 1);
    assert.deepStrictEqual(room.deadReveal, { city: 0, mafia: 1 });
    await waitFor(() => dead.box.state.reportsLeft === 1 && dead.box.state.deadReveal && dead.box.state.deadReveal.mafia === 1);
    const reveal = dead.box.state.deadReveal;
    assert.deepStrictEqual(Object.keys(reveal).sort(), ['city', 'mafia']);
    assert.equal(reveal.city, 0);
    assert.equal(reveal.mafia, 1);
    const blob = JSON.stringify(reveal);
    assert.equal(blob.includes(mafiaOut.name), false);
    assert.equal(blob.includes(mafiaOut.role), false);
    assert.equal(blob.includes(cityBack.name), false);
  } finally {
    for (const c of clients) c.close();
    resetForTests();
    await new Promise(resolve => server.close(() => resolve()));
  }
});
